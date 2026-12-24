import { useState } from 'react';
import { blankFood, draftOf, foodProblem, inputOf, PER, type FoodDraft } from '../../core/foodForm.ts';
import type { Basis, Nutrient } from '../../core/types.ts';
import { foodById, updateFood } from '../../db/foods.ts';
import { createAndAdd } from '../add/add.ts';
import styles from '../add/Add.module.css';
import { useDraft } from '../drafts.ts';
import { writeFoods } from '../foods.ts';
import { Button, Choice, List, MacroDot, MACROS, NumberField, Screen, Section, TextField } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { back } from '../nav.ts';

const BASES = (['g', 'ml', 'piece'] as const).map((value) => ({ value, label: PER[value] }));
const UNITS: Record<Basis, string> = { g: 'g', ml: 'ml', piece: 'pièces' };
/** Le champ laisse passer une valeur trop haute : foodProblem la dit, au lieu de la ramener en silence à la borne. */
const ANY = { min: 0, max: Infinity, optional: true } as const;

/** Un aliment créé ou modifié (A12). `seedName` : le nom cherché, à reprendre. */
export function FoodScreen({ foodId, seedName = '' }: { foodId?: number; seedName?: string }) {
  const found = useLive(async (db) => (foodId === undefined ? null : foodById(db, foodId)), [foodId]);
  const [typed, setDraft] = useDraft<FoodDraft | null>('draft.food', null);
  const [saving, setSaving] = useState(false);

  const saved = found && draftOf(found.food, found.units);
  const draft = typed ?? (foodId === undefined ? blankFood(seedName) : saved);
  if (!draft) return <Screen title="Aliment">{null}</Screen>;

  const { name, basis, values, unit } = draft;
  const change = (part: Partial<FoodDraft>) => setDraft({ ...draft, ...part });
  const field = (key: Nutrient) => ({
    ...ANY,
    value: values[key],
    onChange: (x: number | null) => change({ values: { ...values, [key]: x } }),
  });
  const input = inputOf(draft);
  const problem = foodProblem(input);
  const save = async () => {
    setSaving(true);
    try {
      if (foodId === undefined) return await createAndAdd(input);
      await writeFoods((db) => updateFood(db, foodId, input));
      back();
    } catch {
      setSaving(false); // write() a déjà montré l'erreur ; la saisie reste
    }
  };

  return (
    <Screen
      title="Aliment"
      footer={
        <>
          <p className={styles.problem} role="status">
            {problem?.text}
          </p>
          <Button tone="primary" wide disabled={saving || !!problem} onPress={() => void save()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <List>
        <TextField label="Nom" value={name} onChange={(name) => change({ name })} autoFocus={!name} />
      </List>
      <Section title="Valeurs pour">
        <Choice label="Valeurs pour" value={basis} onChange={(basis) => change({ basis })} options={BASES} />
      </Section>
      <List>
        <NumberField label="Calories" unit="kcal" {...field('kcal')} />
        {MACROS.map(({ key, label }) => (
          <NumberField key={key} label={label} leading={<MacroDot macro={key} />} unit="g" {...field(key)} />
        ))}
      </List>
      <Section title="Une mesure, si tu veux">
        <List>
          <TextField
            label="Mesure"
            placeholder="tranche"
            maxLength={40}
            value={unit.label}
            onChange={(label) => change({ unit: { ...unit, label } })}
          />
          <NumberField
            label="Vaut"
            unit={UNITS[basis]}
            {...ANY}
            value={unit.amount}
            onChange={(amount) => change({ unit: { ...unit, amount } })}
          />
        </List>
      </Section>
    </Screen>
  );
}
