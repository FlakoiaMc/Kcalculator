import type { Ingredient } from '../core/dish.ts';
import { baseUnit } from '../core/measure.ts';
import { NUTRIENTS, type Basis, type Food, type FoodUnit, type Quantity, type Values } from '../core/types.ts';
import { ingredientOf } from '../recipes/library.ts';
import type { RecipeTables } from '../recipes/tables.ts';
import type { Db } from './db.ts';
import { foodById } from './foods.ts';
import { addRecipeFood, createRecipe } from './recipes.ts';

/** Une recette lue d'une page (R13) : ce que l'écran montre pour accord, et ce qui s'en range dans mes recettes. */
export interface LinkRecipe {
  address: string;
  title: string;
  portions: number;
  /** La page ne dit pas les portions. */
  estimated: boolean;
  minutes: number | null;
  /** Le nom d'une photo rangée (D12). */
  photo: string | null;
  lines: LinkLine[];
}

/** Un ingrédient, pour toute la recette, à son poids cru. */
export interface LinkLine extends Quantity {
  id: number;
  /** Ce que la page écrit : « 2 gousses ». */
  said: string;
  name: string;
  /** null : aucun aliment sûr, il se cherche (I11). */
  foodId: number | null;
  /** Le poids lu, cru. */
  grams: number;
  /** 'user' : quantité changée ici. Sinon, un poids hors de 1 à 2 000 g se fait confirmer (I8). */
  origin: 'given' | 'user';
}

/** La fiche d'un ingrédient, ses mesures, et ce qu'il devient une fois servi ; null : il se sert tel quel. */
export interface LinkFood {
  food: Food;
  units: FoodUnit[];
  served: { food: Food; ratio: number } | null;
}
export type LinkFoods = ReadonlyMap<number, LinkFood>;

/** La ligne de la table qui a ce code, cru ou servi (R23). Trouvée par le nom seul, elle ne dit pas ce que pèse celui-ci une fois cuit. */
function rowOf({ source, source_code: code, name }: Pick<Food, 'source' | 'source_code' | 'name'>, tables: RecipeTables | null): Ingredient | null {
  const row = tables && source === 'ciqual' ? ingredientOf(tables, { code, name }) : null;
  return row && (row.raw === code || row.served === code) ? row : null;
}

const ciqualFood = (db: Db, code: string) => db.get<Food>("SELECT * FROM food_current WHERE source = 'ciqual' AND source_code = ?", [code]);

/** La fiche crue d'un aliment servi : « Riz blanc, cuit » rend « Riz blanc, cru ». null : la table ne le connaît pas. */
export async function rawFood(db: Db, foodId: number, tables: RecipeTables | null): Promise<number | null> {
  const food = await db.get<Food>('SELECT * FROM food_current WHERE id = ?', [foodId]);
  const row = food && rowOf(food, tables);
  return row ? ((await ciqualFood(db, row.raw))?.id ?? null) : null;
}

async function servedFood(db: Db, food: Food, tables: RecipeTables | null): Promise<LinkFood['served']> {
  const row = rowOf(food, tables);
  if (!row || row.raw !== food.source_code || row.served === row.raw) return null;
  const served = await ciqualFood(db, row.served);
  // À calories égales (R10) : sans elles, rien ne dit ce que pèse la part servie.
  return served?.kcal && food.kcal ? { food: served, ratio: food.kcal / served.kcal } : null;
}

export async function linkFoods(db: Db, ids: readonly (number | null)[], tables: RecipeTables | null): Promise<LinkFoods> {
  const wanted = [...new Set(ids)].filter((id) => id !== null);
  const found = await Promise.all(
    wanted.map(async (id) => {
      const card = await foodById(db, id);
      return card && ([id, { ...card, served: await servedFood(db, card.food, tables) }] as const);
    }),
  );
  return new Map(found.filter((card) => card !== null));
}

const UNKNOWN = Object.fromEntries(NUTRIENTS.map((key) => [key, null])) as Values;

/** Ce que l'ingrédient apporte au plat, tel qu'il se notera : cuit, sa fiche et son poids changent, pas ses calories (R10). */
export function servedLine({ foodId, name, quantity, unit_label, unit_amount }: LinkLine, foods: LinkFoods): Values & Quantity & { food_id: number | null; name: string; basis: Basis } {
  const card = foodId === null ? undefined : foods.get(foodId);
  const as = { quantity, unit_label, unit_amount };
  if (!card) return { ...UNKNOWN, food_id: null, name, basis: 'g', ...as };
  const { id, name: known, basis, ...values } = card.served?.food ?? card.food;
  const shown = Object.fromEntries(NUTRIENTS.map((key) => [key, values[key]])) as Values;
  return { ...shown, food_id: id, name: known, basis, ...(card.served ? inBase(as, basis, card.served.ratio) : as) };
}

const inBase = ({ quantity, unit_amount }: Quantity, basis: Basis, ratio = 1): Quantity => {
  const { label, amount } = baseUnit(basis);
  return { quantity: quantity * unit_amount * ratio, unit_label: label, unit_amount: amount };
};

/** Range la recette dans les miennes, tout ou rien. Un aliment cité deux fois fait une ligne (R10). Rend son numéro. */
export const saveLink = (db: Db, { address, title, portions, minutes, photo, lines }: LinkRecipe, tables: RecipeTables | null): Promise<number> =>
  db.tx(async (tx) => {
    const id = await createRecipe(tx, { name: title, yield_portions: portions, minutes, photo_file: photo, source: 'link', source_ref: address });
    const foods = await linkFoods(tx, lines.map(({ foodId }) => foodId), tables);
    const kept: ReturnType<typeof servedLine>[] = [];
    for (const line of lines.map((line) => servedLine(line, foods))) {
      const same = kept.find(({ food_id }) => food_id !== null && food_id === line.food_id);
      if (!same) kept.push(line);
      else Object.assign(same, inBase(same, same.basis), { quantity: inBase(same, same.basis).quantity + inBase(line, line.basis).quantity });
    }
    for (const [position, { food_id, name, quantity, unit_label, unit_amount }] of kept.entries())
      if (food_id !== null) await addRecipeFood(tx, id, food_id, { quantity, unit_label, unit_amount });
      else await tx.run('INSERT INTO recipe_line (recipe_id, position, name, quantity, unit_label, unit_amount) VALUES (?, ?, ?, ?, ?, ?)', [id, position, name, quantity, unit_label, unit_amount]);
    return id;
  });
