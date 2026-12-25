import { useState } from 'react';
import { doubtOf, draftOf, inputOf } from '../../core/foodForm.ts';
import { fmtKcal, plural } from '../../core/format.ts';
import { changeUnit, counterOf, unitChoices } from '../../core/measure.ts';
import { totals } from '../../core/nutrition.ts';
import type { Quantity } from '../../core/types.ts';
import type { Db } from '../../db/db.ts';
import { foodById, quantitiesToAdd, updateFood } from '../../db/foods.ts';
import { addPackaged, partQuantity, partsOf } from '../../db/parts.ts';
import { correctFood } from '../../db/products.ts';
import { BigKcal, KcalCard, MacroCards, MinorCard } from '../entry/Amounts.tsx';
import { Doubt } from '../entry/Doubt.tsx';
import { writeFoods } from '../foods.ts';
import { Badge, Button, Card, Choice, Stepper } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import type { AddLine } from './add.ts';
import styles from './Scan.module.css';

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

async function readCard(db: Db, foodId: number) {
  const [found, quantities, parts] = await Promise.all([foodById(db, foodId), quantitiesToAdd(db, [foodId]), partsOf(db, foodId)]);
  if (!found) return null;
  // Un plat préparé se mange en entier : c'est sa part qui se propose (P14).
  const suggested = found.food.is_dish ? partQuantity(found.units, found.food.basis) : quantities.get(foodId)!;
  return { ...found, parts, suggested };
}

/** Ce qu'« Ajouter » fera d'un plat préparé : ses aliments (A17), ou lui tel quel, et pourquoi (P13). */
function Foods({ parts, read }: { parts: readonly { part_id: number; name: string }[]; read: boolean }) {
  if (!parts.length) return <p className={styles.quiet}>{read ? "Sa liste d'ingrédients ne suffit pas." : "Tel quel pour l'instant."}</p>;
  return (
    <div className={styles.foods}>
      <span className={styles.pictures}>
        {parts.slice(0, 4).map(({ part_id, name }) => (
          <FoodPicture key={part_id} food={{ name }} size={34} />
        ))}
      </span>
      <p>
        {parts.length} {plural(parts.length, 'aliment')}
      </p>
    </div>
  );
}

/** La fiche d'un produit lu : ce qu'il est, ce qu'il apporte, combien. Ses valeurs sont celles de l'étiquette, même s'il se décompose (P13). */
export function Found({ foodId, replacing, saving, onAdd, onReplace, onLabel }: FoundProps) {
  const card = useLive((db) => readCard(db, foodId), [foodId]);
  const [chosen, setChosen] = useState<Quantity>();
  if (!card) return null;

  const { food, units, parts, suggested } = card;
  const quantity = chosen ?? suggested;
  const unit = { label: quantity.unit_label, amount: quantity.unit_amount };
  const choices = unitChoices(food.basis, units, unit);
  const total = totals([{ ...food, ...quantity }]);
  const doubt = doubtOf(food);
  const add = (more: boolean) => onAdd(async (tx, entryId) => (await addPackaged(tx, entryId, foodId, quantity)).lineIds[0]!, food.name, more);
  // P5 : rien n'est encore noté, seule la fiche change.
  const correct = (kcal: number) =>
    writeFoods((tx) =>
      food.source === 'personal'
        ? updateFood(tx, foodId, { ...inputOf(draftOf(food, units)), kcal })
        : correctFood(tx, foodId, { kcal }),
    );

  return (
    <>
      <div className={styles.product}>
        <span className={styles.picture}>
          <FoodPicture food={food} size={72} />
        </span>
        <div className={styles.what}>
          <h2 className={styles.title}>{food.name}</h2>
          {food.brand && <p className={styles.quiet}>{food.brand}</p>}
        </div>
      </div>
      {!replacing && food.is_dish === 1 && <Foods parts={parts} read={food.parts_at !== null} />}
      {doubt && (
        <Card>
          <div className={styles.doubt}>
            <p>
              <Badge>valeurs douteuses</Badge>
            </p>
            <Doubt doubt={doubt} onCorrect={(kcal) => void correct(kcal)} />
            <Button wide icon="label" onPress={onLabel}>
              Lire l'étiquette
            </Button>
          </div>
        </Card>
      )}
      {!replacing && (
        <>
          <div className={styles.total} role="group" aria-label="Pour cette quantité">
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
          <Button tone="card" wide disabled={saving} onPress={() => add(true)}>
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
