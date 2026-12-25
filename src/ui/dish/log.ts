/** Noter une recette, de sa fiche ou de la feuille d'ajout (R4, R11, R17). */
import { dayOf, timeOf } from '../../core/day.ts';
import { timeIn } from '../../core/meal.ts';
import { round } from '../../core/numbers.ts';
import type { Section, Totals } from '../../core/types.ts';
import { budgetsOf, dayFacts } from '../../db/budget.ts';
import type { Db } from '../../db/db.ts';
import { adoptDish, logDish, setStar, type ServedLine } from '../../db/dishes.ts';
import { removeEntries } from '../../db/journal.ts';
import { logRecipe, recipeView, setFavorite } from '../../db/recipes.ts';
import { ignoreDoubleTap } from '../kit/press.ts';
import type { ShelfDish } from '../library.ts';
import { write } from '../live.ts';
import { goTab, push, sectionNow, setDay, useNav } from '../nav.ts';
import { toast } from '../toast.ts';
import { addedText, type Left } from './shown.ts';

interface NoteOptions {
  /** Sa version low FODMAP. */
  adapted?: boolean;
  /** Absente : celle du moment. */
  section?: Section;
  portions?: number;
  /** L'entrée en cours, où elle verse ses lignes. */
  entryId?: number;
  /** De la feuille d'ajout : le jour affiché, à l'heure de la section choisie (J6, J31). */
  at?: { day: string; time: string };
}

/** De l'accueil, le jour qu'il montre ; d'ailleurs, aujourd'hui. */
export const dayFrom = ({ tab, day }: Pick<ReturnType<typeof useNav.getState>, 'tab' | 'day'>): string => (tab === 'home' ? day : dayOf(new Date()));

/** Le numéro d'une des miennes ; null : de la bibliothèque. */
export const ownId = ({ ref }: Pick<ShelfDish, 'ref'>): number | null => (ref.startsWith('recipe:') ? Number(ref.slice('recipe:'.length)) : null);

/** Note une recette telle que sa fiche la montre, servie. Rend l'entrée. */
export function noteDish(dish: ShelfDish, { adapted = false, section = sectionNow(), portions = 1, entryId, at }: NoteOptions = {}): Promise<number> {
  const { day, time } = at ?? { day: dayFrom(useNav.getState()), time: timeIn(section, timeOf(new Date())) };
  return write((tx) => noteIn(tx, dish, adapted, { day, time, portions, ...(entryId !== undefined && { entryId }) }));
}

/** La même, dans une écriture déjà ouverte : un plat au milieu d'une phrase (A16). */
export async function noteIn(tx: Db, dish: ShelfDish, adapted: boolean, to: { entryId?: number; day: string; time: string; portions: number }): Promise<number> {
  const id = ownId(dish);
  const changed = adapted && dish.adapted !== null;
  if (id !== null && !changed) return logRecipe(tx, id, to);
  return logDish(tx, { ref: dish.ref, title: dish.title, lines: await linesOf(tx, dish, id, changed) }, to);
}

/** Les fiches à noter. Dans la version low FODMAP d'une des miennes, ce qui ne change pas garde sa fiche à elle, qui n'est pas celle de la table. */
async function linesOf(tx: Db, dish: ShelfDish, id: number | null, changed: boolean): Promise<ServedLine[]> {
  const mine = id === null ? null : await recipeView(tx, id);
  const version = changed ? dish.adapted!.version : null;
  return (version?.dish ?? dish).lines.map(({ ingredient, grams }, i) => {
    const from = version?.origins[i];
    const line = from?.same ? mine?.lines[from.index] : undefined;
    if (!mine || !line?.food_id) return { code: ingredient!.served, grams: grams! };
    const { quantity, unit_label, unit_amount } = line;
    return { foodId: line.food_id, q: { quantity: quantity / mine.recipe.yield_portions, unit_label, unit_amount } };
  });
}

/** Ce qu'il restera ce jour-là, une fois ça mangé : ce que l'accueil dira. null : pas de cible, ou rien de connu à compter. */
export async function leftAfter(db: Db, day: string, more: Pick<Totals, 'kcal' | 'kcal_unknown'>): Promise<Left | null> {
  const [budget, [facts]] = await Promise.all([budgetsOf(db, [day]), dayFacts(db, day, day)]);
  const target = budget.get(day)?.kcal;
  if (target === undefined) return null;
  const unknown = more.kcal_unknown + (facts?.kcal_unknown ?? 0) + (facts?.pending ?? 0) > 0;
  return { kcal: target - round((facts?.kcal ?? 0) + more.kcal), unknown };
}

/** « Ajouter au soir » : noté, puis l'accueil, au jour où c'est rangé. */
export async function addAndGoHome(dish: ShelfDish, { adapted, section }: { adapted: boolean; section: Section }): Promise<void> {
  const day = dayFrom(useNav.getState());
  const entryId = await noteDish(dish, { adapted, section });
  ignoreDoubleTap(); // une carte du journal vient sous le doigt
  goTab('home');
  setDay(day);
  toast(addedText(dish.title, section), () => write((db) => removeEntries(db, [entryId])));
}

/** « Modifier la recette » : une des miennes s'ouvre ; une de la bibliothèque entre d'abord dans les miennes, une fois (R12). */
export async function editDish(dish: ShelfDish): Promise<void> {
  const recipeId = ownId(dish) ?? (await write(async (tx) => adoptDish(tx, { ...dish, lines: await linesOf(tx, dish, null, false) })));
  push({ name: 'recipe', recipeId });
}

/** L'étoile : la recette rejoint mes recettes et les favoris, sans se recopier (R12). */
export function starDish(dish: ShelfDish, on: boolean): Promise<void> {
  const recipeId = ownId(dish);
  return write((tx) => (recipeId === null ? setStar(tx, dish.ref, on) : setFavorite(tx, { recipeId }, on)));
}
