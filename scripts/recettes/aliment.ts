/** « node scripts/recettes/aliment.ts aubergine cuite » : les dix aliments Ciqual que l'appli trouverait, pour choisir un code (R9). */
import { fmt } from '../../src/core/format.ts';
import { prepare, search } from '../../src/core/search.ts';
import { readFoods } from './ciqual.ts';

const query = process.argv.slice(2).join(' ');
if (!query) throw new Error('un nom d’aliment est attendu : node scripts/recettes/aliment.ts aubergine cuite');

const index = [...readFoods().values()].map((food) => prepare({ ...food, label: food.name, group: food.food_group, subgroup: food.food_subgroup }));
const say = (value: number | null) => (value === null ? '?' : fmt(value, 1)).padStart(6);
console.log(`${'code'.padEnd(6)}${['kcal', 'P', 'G', 'L'].map((name) => name.padStart(6)).join('')}  pour 100 g`);
for (const { item } of search(query, index, 10))
  console.log(`${item.code.padEnd(6)}${[item.kcal, item.protein, item.carbs, item.fat].map(say).join('')}  ${item.name}`);
