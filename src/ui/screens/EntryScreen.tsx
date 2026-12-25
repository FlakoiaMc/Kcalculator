import { useEffect, useRef, useState } from 'react';
import { entryName } from '../../core/entryName.ts';
import { fmtGrams, plural } from '../../core/format.ts';
import { PORTIONS } from '../../core/measure.ts';
import { partCounter } from '../../core/portion.ts';
import { checkFirst } from '../../core/review.ts';
import { approve } from '../../db/analysis.ts';
import { setEntry, setGrams, type EntryPatch, type LineView } from '../../db/journal.ts';
import { needsKey } from '../ai.ts';
import { entryMenu } from '../copy/menu.ts';
import { EntryTotals } from '../entry/EntryTotals.tsx';
import { lineMenu, LineRow, reviewBadges } from '../entry/LineRow.tsx';
import { correctKcal } from '../entry/correct.ts';
import { Doubt } from '../entry/Doubt.tsx';
import { MinorTiles } from '../entry/MacroTiles.tsx';
import styles from '../entry/Meal.module.css';
import { useOnline } from '../entry/online.ts';
import { Part } from '../entry/Part.tsx';
import { isOpen, Pending, useProgressText } from '../entry/Pending.tsx';
import { Compact } from '../entry/Photo.tsx';
import { isDish, readMeal } from '../entry/read.ts';
import { signsOf } from '../entry/signs.ts';
import { LinePart, TelQuel } from '../entry/TelQuel.tsx';
import { splitAction, Undetailed } from '../entry/Undetailed.tsx';
import { When } from '../entry/When.tsx';
import { backToLabel, deleteEntry, deleteLine, noteAgain, saveAsRecipe } from '../journal.ts';
import {
  ActionRow, Badge, Button, Fiche, Icon, IconButton, List, Medallion, Segments, TitleField, type Macro,
} from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import { back, goTab, openSheet, type MenuAction } from '../nav.ts';
import { MealStage, pastelOf } from '../picture/MealPicture.tsx';

/** Un repas ouvert (partie 6). `lineId` : la ligne à ouvrir en arrivant. */
export function EntryScreen({ entryId, lineId }: { entryId: number; lineId?: number }) {
  const view = useLive((db) => readMeal(db, entryId), [entryId]);
  const [open, setOpen] = useState(lineId);
  const [macro, setMacro] = useState<Macro>();
  const [reading, setReading] = useState<'part' | 'per100'>('part');
  const list = useRef<HTMLDivElement>(null);
  const progress = useProgressText(view?.analysis ?? null);
  const online = useOnline();
  // L'aliment changé, la feuille d'ajout revient sur cet écran, déjà là, avec la ligne à rouvrir.
  const [asked, setAsked] = useState(lineId);
  if (asked !== lineId) {
    setAsked(lineId);
    setOpen(lineId);
  }
  useEffect(() => {
    if (view === null) goTab('home');
  }, [view]);

  const pastel = pastelOf(entryId);
  if (!view) return <Fiche title="Repas" pastel={pastel} picture={null}>{null}</Fiche>;
  const { entry, lines, cards, analysis, grams, packagings } = view;
  const save = (patch: EntryPatch) => write((db) => setEntry(db, entryId, patch));
  const names = lines.map(({ name }) => name);
  const first = checkFirst(lines);
  const correction = analysis?.kind === 'correction' && isOpen(analysis) ? analysis : null;
  const failed = analysis?.kind === 'correction' && analysis.state === 'failed';
  const review = entry.needs_review === 1;
  const news = correction?.state === 'answered' ? 'Correction prête' : failed ? 'Correction ratée' : correction && progress;
  const correct = () => (correction || failed || needsKey('correction')) && openSheet({ name: 'correction', entryId });
  const several = lines.length > 1;
  const [line, card] = [lines[0], cards[0]];
  /** Un plat noté tel quel (A20). */
  const plain = !several && line && card && isDish(card.food) ? { line, card, signs: signsOf(line, card, online), badges: review ? reviewBadges(line, false) : [] } : null;
  const for100 = several && grams !== null && reading === 'per100' ? grams : null;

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
  const labelled = packagings.filter((pack) => pack.split || pack.canSplit);
  const actions: MenuAction[] = [
    ...labelled.map((pack): MenuAction => {
      const of = labelled.length > 1 ? ` : ${pack.name}` : ''; // deux emballages dans le même repas
      return pack.split
        ? { label: `Revenir à l'étiquette${of}`, icon: 'label', run: () => void backToLabel(entryId, pack.foodId).catch(() => {}) }
        : splitAction(pack, `Décomposer${of}`);
    }),
    ...(plain ? lineMenu(plain.line, plain.card, () => changeFood(plain.line)) : []),
    ...entryMenu(view),
    { label: 'Changer le jour', icon: 'calendar', run: () => openSheet({ name: 'calendar', day: entry.day, pick: (day) => void save({ day }) }) },
  ];
  /** « 8 aliments » amène la liste sous la barre, qui dit alors le nom et les calories. */
  const showFoods = () => {
    const scroller = list.current!.closest('[data-scroll]')!;
    const top = list.current!.getBoundingClientRect().top - scroller.previousElementSibling!.getBoundingClientRect().bottom - 8;
    scroller.scrollBy({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  return (
    <Fiche
      title="Repas"
      pastel={pastel}
      stage={several ? 242 : 252}
      picture={<MealStage picture={view.picture} lines={lines} />}
      action={
        lines.length > 0 && (
          <span className={styles.more}>
            <IconButton label="Plus : Repas" icon="more" tone="top" onPress={() => openSheet({ name: 'menu', title: view.title, actions })} />
          </span>
        )
      }
      compact={<Compact view={view} />}
      footer={
        lines.length > 0 && (
          <div className={styles.foot} data-review={review || undefined}>
            {review ? (
              <>
                <Button tone="card" wide icon="spark" onPress={correct}>
                  Corriger
                  {news && <small className={styles.news}> {news}</small>}
                </Button>
                <Button tone="primary" wide icon="check" onPress={() => void write((db) => approve(db, entryId))}>
                  C'est bon
                </Button>
              </>
            ) : (
              <>
                <Button tone="card" wide icon="again" onPress={() => void noteAgain(entryId)}>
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
      <div className={styles.box}>
        <div className={styles.head}>
          <div className={styles.name}>
            <TitleField label="Nom" value={entry.name} onChange={(name) => save({ name })} placeholder={entryName('', names)} />
          </div>
          <When entry={entry} brand={several ? null : (card?.food.brand ?? null)} onSave={save} />
          {lines.length > 0 && <EntryTotals view={view} macro={macro} onMacro={setMacro} />}
        </div>
      </div>
      {lines.length === 0 && <Pending entry={entry} analysis={analysis} />}
      {plain && (
        <>
          <TelQuel line={plain.line} units={plain.card.units} />
          {plain.signs.doubt && <Doubt doubt={plain.signs.doubt} onCorrect={(kcal) => void correctKcal(plain.card, plain.line.id, kcal)} />}
          {plain.badges.length > 0 && (
            <p className={styles.worth}>
              {plain.badges.map(([text, icon]) => (
                <Badge key={text} {...(icon && { icon })}>
                  {text}
                </Badge>
              ))}
            </p>
          )}
        </>
      )}
      {!plain && line && !several && <LinePart key={line.unit_label} line={line} />}
      {several &&
        (grams === null ? (
          <Part key="parts" value={entry.portions} {...PORTIONS} onChange={(portions) => save({ portions })} />
        ) : (
          <Part key="grams" unit="g" value={grams} {...partCounter(grams, entry.portions)} onChange={(next) => write((db) => setGrams(db, entryId, next))} />
        ))}
      {lines.length > 0 && !plain && (
        <div ref={list} className={styles.list}>
          {several && grams !== null && (
            <Segments
              label="Lire les quantités"
              options={[{ value: 'part', label: `Dans ma part, ${fmtGrams(grams)}` }, { value: 'per100', label: 'Pour 100\u00a0g' }]}
              value={reading}
              onChange={setReading}
            />
          )}
          <div className={styles.listHead}>
            <h2>
              <button type="button" className={styles.count} onClick={showFoods}>
                {lines.length} {plural(lines.length, 'aliment')}
                <Icon name="next" size={16} />
              </button>
            </h2>
            <button type="button" className={styles.add} onClick={() => openSheet({ name: 'add', entryId })}>
              <Icon name="plus" size={18} />
              Ajouter un aliment
            </button>
          </div>
          <div className={styles.foods}>
            <List label="Aliments">
              {lines.map((line, i) => (
                <LineRow
                  key={line.id}
                  line={line}
                  part={for100}
                  card={cards[i]!}
                  open={open === line.id}
                  review={review}
                  first={first.includes(line.id)}
                  macro={macro}
                  onToggle={() => setOpen((now) => (now === line.id ? undefined : line.id))}
                  onClose={() => setOpen((now) => (now === line.id ? undefined : now))}
                  onChangeFood={() => changeFood(line)}
                  onDelete={() => removeLine(line)}
                />
              ))}
            </List>
          </div>
        </div>
      )}
      {lines.length > 0 && (
        <>
          <Undetailed view={view} />
          <button type="button" className={styles.save} onClick={() => void saveAsRecipe(entryId).catch(() => {})}>
            <Medallion icon="recipe" />
            <span>Enregistrer comme recette</span>
            <Icon name="next" size={16} />
          </button>
          <MinorTiles total={view.total} />
        </>
      )}
      <List>
        {lines.length > 0 && analysis && !review && <ActionRow label="Corriger" icon="spark" detail={news} onPress={correct} />}
        {lines.length > 0 && review && (
          <ActionRow label="Noter à nouveau" icon="again" onPress={() => void noteAgain(entryId)} />
        )}
        <ActionRow label="Supprimer" icon="trash" onPress={remove} />
      </List>
    </Fiche>
  );
}
