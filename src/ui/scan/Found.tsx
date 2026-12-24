import { useState } from 'react';
import { emojiOf } from '../../core/emoji.ts';
import { doubtOf, draftOf, inputOf } from '../../core/foodForm.ts';
import { fmtKcal } from '../../core/format.ts';
import { changeUnit, counterOf, unitChoices } from '../../core/measure.ts';
import { totals } from '../../core/nutrition.ts';
import type { Quantity } from '../../core/types.ts';
import type { Db } from '../../db/db.ts';
import { foodById, quantitiesToAdd, updateFood } from '../../db/foods.ts';
import { addFood } from '../../db/journal.ts';
import { correctFood } from '../../db/products.ts';
import { BigKcal, KcalCard, MacroCards, MinorCard } from '../entry/Amounts.tsx';
import { Doubt } from '../entry/Doubt.tsx';
import entry from '../entry/Entry.module.css';
import { writeFoods } from '../foods.ts';
import { Badge, Button, Choice, Stepper } from '../kit/index.ts';
import { useLive } from '../live.ts';
import styles from './Scan.module.css';

type AddLine = (tx: Db, entryId: number) => Promise<number>;

export interface FoundProps {
  foodId: number;
  /** « Changer l'aliment » : la ligne garde son poids (J13), il n'y a rien à régler. */
  replacing: boolean;
  saving: boolean;
  /** `more` : « Et un autre » garde la caméra et la même entrée. */
  onAdd: (addLine: AddLine, name: string, more: boolean) => void;
  onReplace: (foodId: number) => void;
  /** « Lire l'étiquette », pour une fiche douteuse (I15). */
  onLabel: () => void;
}

/** La fiche d'un produit lu : ce qu'il est, ce qu'il apporte, combien. */
export function Found({ foodId, replacing, saving, onAdd, onReplace, onLabel }: FoundProps) {
  const card = useLive(
    async (db) => {
      const [found, quantities] = await Promise.all([foodById(db, foodId), quantitiesToAdd(db, [foodId])]);
      return found && { ...found, suggested: quantities.get(foodId)! };
    },
    [foodId],
  );
  const [chosen, setChosen] = useState<Quantity>();
  if (!card) return null;

  const { food, units, suggested } = card;
  const quantity = chosen ?? suggested;
  const unit = { label: quantity.unit_label, amount: quantity.unit_amount };
  const choices = unitChoices(food.basis, units, unit);
  const total = totals([{ ...food, ...quantity }]);
  const doubt = doubtOf(food);
  const add = (more: boolean) => onAdd((tx, entryId) => addFood(tx, entryId, foodId, quantity), food.name, more);
  // P5 : rien n'est encore noté, seule la fiche change.
  const correct = (kcal: number) =>
    writeFoods((tx) =>
      food.source === 'personal'
        ? updateFood(tx, foodId, { ...inputOf(draftOf(food, units)), kcal })
        : correctFood(tx, foodId, { kcal }),
    );

  return (
    <>
      <div className={entry.product}>
        <span className={entry.emoji} aria-hidden="true">
          {emojiOf(food.name) ?? '🍽️'}
        </span>
        <div>
          <h2 className={styles.title}>{food.name}</h2>
          {food.brand && <p className={styles.quiet}>{food.brand}</p>}
        </div>
      </div>
      {doubt && (
        <div className={styles.values}>
          <p>
            <Badge>valeurs douteuses</Badge>
          </p>
          <Doubt doubt={doubt} onCorrect={(kcal) => void correct(kcal)} />
          <Button wide icon="label" onPress={onLabel}>
            Lire l'étiquette
          </Button>
        </div>
      )}
      {!replacing && (
        <>
          <div className={entry.inSheet} role="group" aria-label="Pour cette quantité">
            <KcalCard>
              <p>
                <BigKcal text={fmtKcal(total.kcal_unknown ? null : total.kcal)} />
              </p>
            </KcalCard>
            <MacroCards total={total} lines={1} />
            <MinorCard total={total} lines={1} />
          </div>
          <Stepper
            label="Quantité"
            value={quantity.quantity}
            onChange={(next) => setChosen({ ...quantity, quantity: next })}
            {...counterOf(unit)}
          />
          <Choice
            label="Mesure"
            value={unit.label}
            options={choices.map(({ label }) => ({ value: label, label }))}
            onChange={(label) => {
              const to = choices.find((choice) => choice.label === label)!;
              // Sur iPhone, le champ garde le focus et y rangerait son ancien nombre : il le rend d'abord.
              const { activeElement } = document;
              if (activeElement instanceof HTMLInputElement && activeElement.type !== 'radio') activeElement.blur();
              setChosen((now) => changeUnit(now ?? suggested, to));
            }}
          />
          {(food.basis === 'ml' || unit.label === 'ml') && <p className={styles.quiet}>1 ml compte pour 1 g</p>}
        </>
      )}
      {replacing ? (
        <Button tone="primary" wide disabled={saving} onPress={() => onReplace(foodId)}>
          Remplacer
        </Button>
      ) : (
        <div className={styles.pair}>
          <Button wide disabled={saving} onPress={() => add(true)}>
            Et un autre
          </Button>
          <Button tone="primary" wide disabled={saving} onPress={() => add(false)}>
            Ajouter
          </Button>
        </div>
      )}
    </>
  );
}
