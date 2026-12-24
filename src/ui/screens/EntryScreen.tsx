import { useEffect, useState } from 'react';
import { entryName } from '../../core/entryName.ts';
import { fmtKcal } from '../../core/format.ts';
import { MEAL_LABELS } from '../../core/meal.ts';
import { PORTIONS } from '../../core/measure.ts';
import { totals } from '../../core/nutrition.ts';
import { MEALS } from '../../core/types.ts';
import type { Db } from '../../db/db.ts';
import { foodById } from '../../db/foods.ts';
import { entryView, setEntry, type EntryPatch, type LineView } from '../../db/journal.ts';
import { EntryTotals } from '../entry/EntryTotals.tsx';
import { LineRow } from '../entry/LineRow.tsx';
import { sumText } from '../home/amounts.ts';
import {
  ActionRow, Button, DayField, List, Screen, Section, SelectField, StepperField, TimeField, TitleField,
} from '../kit/index.ts';
import { deleteEntry, deleteLine, noteAgain } from '../journal.ts';
import { useLive, write } from '../live.ts';
import { goTab, openSheet } from '../nav.ts';

const MEAL_OPTIONS = MEALS.map((value) => ({ value, label: MEAL_LABELS[value] }));

/** L'entrée et la fiche de chaque ligne, lues ensemble : l'éditeur s'ouvre avec toutes ses mesures. */
async function readEntry(db: Db, entryId: number) {
  const view = await entryView(db, entryId);
  if (!view) return null;
  const cards = await Promise.all(view.lines.map(({ food_id }) => (food_id === null ? null : foodById(db, food_id))));
  return { ...view, cards };
}

/** Une entrée (partie 6). `lineId` : la ligne à ouvrir en arrivant. */
export function EntryScreen({ entryId, lineId }: { entryId: number; lineId?: number }) {
  const view = useLive((db) => readEntry(db, entryId), [entryId]);
  const [open, setOpen] = useState(lineId);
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
  const { entry, lines, total, cards } = view;
  const save = (patch: EntryPatch) => write((db) => setEntry(db, entryId, patch));
  const names = lines.map(({ name }) => name);
  const perPortion = totals(lines);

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
      heading={
        <TitleField label="Nom" value={entry.name} onChange={(name) => save({ name })} placeholder={entryName('', names)} />
      }
    >
      <List>
        <DayField label="Jour" value={entry.day} onChange={(day) => save({ day })} />
        <TimeField label="Heure" value={entry.time} onChange={(time) => save({ time })} />
        <SelectField label="Repas" value={entry.meal} onChange={(meal) => save({ meal })} options={MEAL_OPTIONS} />
      </List>
      {lines.length > 0 && <EntryTotals total={total} />}
      {lines.length > 1 && (
        <List>
          <StepperField
            label="Portions"
            value={entry.portions}
            {...PORTIONS}
            onChange={(portions) => save({ portions })}
          />
        </List>
      )}
      <Section
        title={entry.portions === 1 ? 'Aliments' : 'Pour 1 portion'}
        aside={entry.portions !== 1 && sumText(fmtKcal, perPortion.kcal, perPortion.kcal_unknown, lines.length)}
      >
        <List>
          {lines.map((line, i) => (
            <LineRow
              key={line.id}
              line={line}
              card={cards[i]!}
              open={open === line.id}
              onToggle={() => setOpen(open === line.id ? undefined : line.id)}
              onChangeFood={() => changeFood(line)}
              onDelete={() => removeLine(line)}
            />
          ))}
          <ActionRow label="Ajouter un aliment" icon="plus" onPress={() => openSheet({ name: 'add', entryId })} />
        </List>
      </Section>
      <Button wide icon="again" disabled={!lines.length} onPress={() => void noteAgain(entryId)}>
        Noter à nouveau
      </Button>
      <Button tone="quiet" wide icon="trash" onPress={remove}>
        Supprimer
      </Button>
    </Screen>
  );
}
