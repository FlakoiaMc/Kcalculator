import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addFood, createEntry } from '../../db/journal.ts';
import { createFood } from '../../db/foods.ts';
import { openSchema } from '../../db/migrate.ts';
import { openNode } from '../../db/node.ts';
import { recentKeys } from './recent.ts';

const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const G100 = { quantity: 100, unit_label: 'g', unit_amount: 1 };

test('R4 « Déjà utilisés » mêle recettes et aliments, le dernier noté d’abord ; une recette passe avant ce qu’elle contient', async () => {
  const db = openNode();
  await openSchema(db);
  const [bean, rice, egg] = [
    await createFood(db, { ...NOTHING, name: 'Haricots', basis: 'g', unit: null }),
    await createFood(db, { ...NOTHING, name: 'Riz', basis: 'g', unit: null }),
    await createFood(db, { ...NOTHING, name: 'Oeuf', basis: 'g', unit: null }),
  ];
  const eat = async (at: string, foodId: number) => {
    const id = await createEntry(db, { day: '2026-12-24', time: '12:30' });
    await db.run('UPDATE entry SET created_at = ? WHERE id = ?', [at, id]);
    await addFood(db, id, foodId, G100);
    return id;
  };
  const cook = (name: string, at: string | null) => db.run('INSERT INTO recipe (name, last_used_at) VALUES (?, ?)', [name, at]);
  const old = await eat('2026-12-22T12:00:00Z', rice);
  await eat('2026-12-23T12:00:00Z', bean); // versé par le chili
  await cook('Chili', '2026-12-23T12:00:00Z');
  await cook('Jamais notée', null);
  await cook('Soupe', '2026-12-21T12:00:00Z');
  assert.deepEqual(await recentKeys(db), ['recipe 1', `food ${bean}`, `food ${rice}`, 'recipe 3']);
  await addFood(db, old, egg, G100); // une ligne ajoutée ce matin à un vieux repas reste la dernière notée
  assert.deepEqual(await recentKeys(db), ['recipe 1', `food ${egg}`, `food ${bean}`, `food ${rice}`, 'recipe 3']);
  await db.close();
});
