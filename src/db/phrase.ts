import { entryName } from '../core/entryName.ts';
import { amountOf, dishKey, knownIn, parsePhrase, portionsSaid, type Said } from '../core/phrase.ts';
import { search, type Prepared } from '../core/search.ts';
import type { FoodItem } from '../core/types.ts';
import type { Db } from './db.ts';
import { foodById, quantitiesToAdd } from './foods.ts';
import { addFood, createEntry } from './journal.ts';

/** Un plat dont l'appli connaît les aliments (A16, « Détailler »). */
export interface KnownDish {
  /** « mealdb:53006 », « recipe:12 » : sa photo (R4). */
  ref: string;
  title: string;
  /** Poids d'une part ; null : inconnu. */
  grams: number | null;
  /** Note tant de parts : ses aliments dans `entryId`, sinon une entrée à son nom. Rend l'entrée. */
  note: (tx: Db, to: { entryId?: number; day: string; time: string; portions: number }) => Promise<number>;
}

/** Un aliment de la phrase et sa fiche ; null : introuvable. `dish` : un plat, ses aliments à la place d'une ligne. */
export interface Read {
  said: Said;
  foodId: number | null;
  dish?: KnownDish | undefined;
}

/** Les aliments d'une phrase : un plat connu sous ce nom entier, sinon la fiche qui lui répond. `dishes`, par `dishKey`. */
export const readLines = (text: string, foods: readonly Prepared<FoodItem>[], dishes: ReadonlyMap<string, KnownDish> = new Map()): Read[] =>
  parsePhrase(text, knownIn(foods, dishes)).map((said) => {
    const dish = dishes.get(dishKey(said.heard ?? said.name));
    return { said, dish, foodId: dish ? null : (search(said.name, foods, 1)[0]?.item.id ?? null) };
  });

/** Une phrase lue sur l'iPhone (A16) : l'entrée et ses lignes d'un seul coup, marquées « ≈ ». Rend l'entrée. */
export const notePhrase = (db: Db, when: { day: string; time: string }, lines: readonly Read[]): Promise<number> =>
  db.tx(async (tx) => {
    const entryId = await (lines.length === 1 && lines[0]!.dish ? alone(tx, when, lines[0]!.said, lines[0]!.dish) : together(tx, when, lines));
    await tx.run('UPDATE entry SET needs_review = 1 WHERE id = ?', [entryId]); // les aliments d'un plat, versés comme à la main, l'ont levé
    return entryId;
  });

/** Un plat et rien d'autre : l'entrée porte son nom et sa photo (A17). */
const alone = (tx: Db, when: { day: string; time: string }, said: Said, dish: KnownDish) => dish.note(tx, { ...when, portions: portionsSaid(said, dish.grams) });

async function together(tx: Db, when: { day: string; time: string }, lines: readonly Read[]): Promise<number> {
  const usual = await quantitiesToAdd(tx, lines.flatMap(({ foodId }) => foodId ?? []));
  const cards = await Promise.all(lines.map(({ said, foodId, dish }) => (dish || said.missing || foodId === null ? null : foodById(tx, foodId))));
  const names = lines.map(({ said, dish }, i) => dish?.title ?? cards[i]?.food.name ?? calledIn(said));
  const first = lines.find(({ dish }) => dish)?.dish;
  // Ses trois premiers aliments ne diraient pas ce que c'était : « Moussaka, pomme » (A17).
  const entryId = await createEntry(tx, { ...when, ...(first && { name: entryName('', names), from_recipe: first.ref }) });
  for (const [i, { said, dish }] of lines.entries()) {
    if (dish) {
      await dish.note(tx, { ...when, entryId, portions: portionsSaid(said, dish.grams) });
      continue;
    }
    const card = cards[i];
    const { quantity: q, origin } = amountOf(said, {
      basis: card?.food.basis ?? 'g',
      units: card?.units ?? [],
      group: card?.food.food_group ?? null,
      ...(card && { usual: usual.get(card.food.id)! }),
    });
    if (card) await addFood(tx, entryId, card.food.id, q, origin);
    // Sans fiche, ses valeurs restent inconnues et la ligne propose chercher, scanner, créer (I11).
    else
      await tx.run(
        `INSERT INTO entry_line (entry_id, position, name, quantity, unit_label, unit_amount, origin)
         VALUES (?1, (SELECT COALESCE(MAX(position) + 1, 0) FROM entry_line WHERE entry_id = ?1), ?2, ?3, ?4, ?5, ?6)`,
        [entryId, calledIn(said), q.quantity, q.unit_label, q.unit_amount, origin],
      );
  }
  return entryId;
}

/** Ce qui a été dit, avec sa majuscule. */
function calledIn({ name, heard = name }: Said): string {
  return heard.slice(0, 1).toUpperCase() + heard.slice(1);
}
