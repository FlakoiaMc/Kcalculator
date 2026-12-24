import { timeOf } from '../../core/day.ts';
import { draftOf, inputOf } from '../../core/foodForm.ts';
import { NUTRIENTS, type FoodInput, type Values } from '../../core/types.ts';
import type { Db } from '../../db/db.ts';
import { createFood, foodById, quantitiesToAdd, updateFood } from '../../db/foods.ts';
import { addFood, changeFood, createEntry } from '../../db/journal.ts';
import { correctFood, foodByBarcode } from '../../db/products.ts';
import { bornEntry } from '../add/add.ts';
import { writeFoods } from '../foods.ts';
import { back, closeSheet, push, useNav } from '../nav.ts';
import { blankForm, type LabelForm } from './form.ts';

/** La fiche de départ : celle du produit scanné si on le connaît, sinon une fiche vide. */
export async function startForm(db: Db, barcode: string | undefined): Promise<LabelForm> {
  const id = barcode && (await foodByBarcode(db, barcode));
  const found = id ? await foodById(db, id) : null;
  if (!found) return blankForm();
  const { source, brand, basis } = found.food;
  const { name, values } = draftOf(found.food, []);
  return { known: { id: found.food.id, source, brand, basis, values }, name, basis, values, kj: null };
}

export const inputOfForm = ({ name, basis, values }: LabelForm): FoodInput => ({ name: name.trim(), basis, ...values, unit: null });

/** Crée la fiche, ou corrige celle qu'on connaît (P6). Rend son identifiant. */
async function writeCard(tx: Db, form: LabelForm, barcode: string | undefined): Promise<number> {
  const { known, values, basis } = form;
  if (!known) return createFood(tx, { ...inputOfForm(form), barcode });
  if (known.source === 'personal') {
    const { food, units } = (await foodById(tx, known.id))!;
    const { unit } = inputOf(draftOf(food, units));
    // « 1 tranche = 1 pièce » ne veut plus rien dire sur une fiche pour 100 g.
    const kept = food.basis === 'piece' && basis !== 'piece' ? null : unit;
    await updateFood(tx, known.id, { ...inputOfForm(form), unit: kept });
  } else {
    const read = Object.fromEntries(NUTRIENTS.flatMap((key) => (values[key] === null ? [] : [[key, values[key]]])));
    await correctFood(tx, known.id, read as Partial<Values>);
  }
  return known.id;
}

/** La fiche acceptée rejoint l'entrée, ou en fait naître une (J5, J6), dans la même écriture ; puis retour au journal. */
export async function addLabel(
  form: LabelForm,
  { entryId, replaceLineId, barcode }: { entryId?: number; replaceLineId?: number; barcode?: string },
): Promise<void> {
  const { day } = useNav.getState();
  const time = timeOf(new Date());
  const known = entryId ?? (await bornEntry());
  await writeFoods(async (tx) => {
    const foodId = await writeCard(tx, form, barcode);
    if (replaceLineId) return changeFood(tx, replaceLineId, foodId);
    const id = known ?? (await createEntry(tx, { day, time }));
    await addFood(tx, id, foodId, (await quantitiesToAdd(tx, [foodId])).get(foodId)!);
  });
  const { layers } = useNav.getState();
  if (layers.at(-1)?.kind !== 'screen') return;
  if (layers.some((layer) => layer.kind === 'sheet')) closeSheet();
  else {
    // Venue du scanner, ouvert depuis une ligne : les deux écrans se retirent.
    const first = layers.findIndex((layer) => layer.kind === 'screen' && ['scanner', 'label'].includes(layer.screen.name));
    for (let depth = layers.length; depth > first; depth--) back();
  }
  if (replaceLineId && entryId) push({ name: 'entry', entryId, lineId: replaceLineId });
}
