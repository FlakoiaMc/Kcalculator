import { useEffect, useState } from 'react';
import { entryName } from '../../core/entryName.ts';
import { fmtGrams, fmtKcal } from '../../core/format.ts';
import { PORTIONS } from '../../core/measure.ts';
import { totals } from '../../core/nutrition.ts';
import { checkFirst } from '../../core/review.ts';
import { analysisOf, approve } from '../../db/analysis.ts';
import type { Db } from '../../db/db.ts';
import { foodById } from '../../db/foods.ts';
import { entryView, setEntry, type EntryPatch, type LineView } from '../../db/journal.ts';
import { needsKey } from '../ai.ts';
import { entryMenu } from '../copy/menu.ts';
import styles from '../entry/Entry.module.css';
import { EntryTotals } from '../entry/EntryTotals.tsx';
import { LineRow } from '../entry/LineRow.tsx';
import { isOpen, Pending, useProgressText } from '../entry/Pending.tsx';
import { Cover, Drawings } from '../entry/Photo.tsx';
import { When } from '../entry/When.tsx';
import { sumText } from '../home/amounts.ts';
import {
  ActionRow, Button, IconButton, List, Screen, Section, Stepper, TitleField, type Macro,
} from '../kit/index.ts';
import { deleteEntry, deleteLine, noteAgain } from '../journal.ts';
import { useLive, write } from '../live.ts';
import { back, goTab, openSheet } from '../nav.ts';
import { usePhoto } from '../photo/MealPicture.tsx';

/** L'entrée, son analyse et la fiche de chaque ligne, lues ensemble : l'éditeur s'ouvre avec toutes ses mesures. */
async function readEntry(db: Db, entryId: number) {
  const view = await entryView(db, entryId);
  if (!view) return null;
  const cards = await Promise.all(view.lines.map(({ food_id }) => (food_id === null ? null : foodById(db, food_id))));
  return { ...view, cards, analysis: await analysisOf(db, entryId) };
}

/** Une entrée (partie 6). `lineId` : la ligne à ouvrir en arrivant. */
export function EntryScreen({ entryId, lineId }: { entryId: number; lineId?: number }) {
  const view = useLive((db) => readEntry(db, entryId), [entryId]);
  const [open, setOpen] = useState(lineId);
  const [macro, setMacro] = useState<Macro>();
  const progress = useProgressText(view?.analysis ?? null);
  const photo = usePhoto(view?.entry.photo_file ?? null);
  // L'aliment changé, la feuille d'ajout revient sur cet écran, déjà là, avec la ligne à rouvrir.
  const [asked, setAsked] = useState(lineId);
  if (asked !== lineId) {
    setAsked(lineId);
    setOpen(lineId);
  }
  useEffect(() => {
    if (view === null) goTab('home');
  }, [view]);

  if (!view) return <Screen title="Entrée">{null}</Screen>;
  const { entry, lines, cards, analysis } = view;
  const save = (patch: EntryPatch) => write((db) => setEntry(db, entryId, patch));
  const names = lines.map(({ name }) => name);
  const perPortion = totals(lines);
  const first = checkFirst(lines);
  const correction = analysis?.kind === 'correction' && isOpen(analysis) ? analysis : null;
  const [shown, unit] = macro ? [macro, fmtGrams] : (['kcal', fmtKcal] as const);
  const failed = analysis?.kind === 'correction' && analysis.state === 'failed';
  const review = entry.needs_review === 1;
  const news = correction?.state === 'answered' ? 'Correction prête' : failed ? 'Correction ratée' : correction && progress;
  const correct = () => (correction || failed || needsKey()) && openSheet({ name: 'correction', entryId });

  const changeFood = (line: LineView) => {
    setOpen(line.id); // `lineId` peut déjà être celle-ci : revenir avec la même valeur n'ouvrirait rien
    openSheet({ name: 'add', entryId, replaceLineId: line.id });
  };
  const removeLine = (line: LineView) => {
    if (lines.length === 1) goTab('home'); // d'abord : l'entrée ne se vide pas sous les yeux
    void deleteLine(line);
  };
  const remove = () => {
    goTab('home');
    void deleteEntry(entryId);
  };

  return (
    <Screen
      title="Entrée"
      action={
        lines.length > 0 && (
          <IconButton
            label="Plus : Entrée"
            icon="more"
            onPress={() => openSheet({ name: 'menu', title: view.title, actions: entryMenu(view) })}
          />
        )
      }
      heading={photo ? <Cover url={photo} /> : <Drawings lines={lines} />}
      footer={
        lines.length > 0 && (
          <div className={styles.foot}>
            {review ? (
              <>
                <Button wide icon="spark" onPress={correct}>
                  Corriger
                  {news && <small className={styles.news}> {news}</small>}
                </Button>
                <Button tone="primary" wide icon="check" onPress={() => void write((db) => approve(db, entryId))}>
                  C'est bon
                </Button>
              </>
            ) : (
              <>
                <Button wide icon="again" onPress={() => void noteAgain(entryId)}>
                  Noter à nouveau
                </Button>
                <Button tone="primary" wide onPress={back}>
                  Terminé
                </Button>
              </>
            )}
          </div>
        )
      }
    >
      <div className={photo ? styles.sheet : styles.top}>
        <When entry={entry} onSave={save} />
        <div className={styles.title}>
          <TitleField label="Nom" value={entry.name} onChange={(name) => save({ name })} placeholder={entryName('', names)} />
          {lines.length > 1 && (
            <div className={styles.portions}>
              <Stepper label="Portions" value={entry.portions} {...PORTIONS} onChange={(portions) => save({ portions })} />
            </div>
          )}
        </div>
      </div>
      {lines.length === 0 ? (
        <Pending entry={entry} analysis={analysis} />
      ) : (
        <>
          <EntryTotals view={view} macro={macro} onMacro={setMacro} />
          <Section
            title={entry.portions === 1 ? 'Aliments' : 'Pour 1 portion'}
            aside={entry.portions !== 1 && sumText(unit, perPortion[shown], perPortion[`${shown}_unknown`], lines.length)}
          >
            <div className={styles.foods}>
              <List>
                {lines.map((line, i) => (
                  <LineRow
                    key={line.id}
                    line={line}
                    card={cards[i]!}
                    open={open === line.id}
                    review={review}
                    first={first.includes(line.id)}
                    macro={macro}
                    onToggle={() => setOpen(open === line.id ? undefined : line.id)}
                    onChangeFood={() => changeFood(line)}
                    onDelete={() => removeLine(line)}
                  />
                ))}
                <ActionRow label="Ajouter un aliment" icon="plus" onPress={() => openSheet({ name: 'add', entryId })} />
              </List>
            </div>
          </Section>
        </>
      )}
      <List>
        {lines.length > 0 && analysis && !review && <ActionRow label="Corriger" icon="spark" detail={news} onPress={correct} />}
        {lines.length > 0 && review && (
          <ActionRow label="Noter à nouveau" icon="again" onPress={() => void noteAgain(entryId)} />
        )}
        <ActionRow label="Supprimer" icon="trash" onPress={remove} />
      </List>
    </Screen>
  );
}
