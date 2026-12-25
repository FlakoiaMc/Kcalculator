import { amountOf, type Said } from '../core/phrase.ts';
import type { Db } from './db.ts';
import { foodById, quantitiesToAdd } from './foods.ts';
import { addFood, createEntry } from './journal.ts';

/** Un aliment de la phrase et sa fiche ; null : introuvable. */
export interface Read {
  said: Said;
  foodId: number | null;
}

/** Une phrase lue sur l'iPhone (A16) : l'entrée et ses lignes d'un seul coup, marquées « ≈ ». Rend l'entrée. */
export const notePhrase = (db: Db, when: { day: string; time: string }, lines: readonly Read[]): Promise<number> =>
  db.tx(async (tx) => {
    const usual = await quantitiesToAdd(tx, lines.flatMap(({ foodId }) => foodId ?? []));
    const entryId = await createEntry(tx, { ...when, needs_review: 1 });
    for (const [position, { said, foodId }] of lines.entries()) {
      const card = foodId === null || said.missing ? null : await foodById(tx, foodId);
      const name = said.heard ?? said.name;
      const { quantity: q, origin } = amountOf(said, {
        basis: card?.food.basis ?? 'g',
        units: card?.units ?? [],
        group: card?.food.food_group ?? null,
        ...(card && { usual: usual.get(card.food.id)! }),
      });
      if (card) await addFood(tx, entryId, card.food.id, q, origin);
      // Sans fiche, ses valeurs restent inconnues et la ligne propose chercher, scanner, créer (I11).
      else
        await tx.run('INSERT INTO entry_line (entry_id, position, name, quantity, unit_label, unit_amount, origin) VALUES (?, ?, ?, ?, ?, ?, ?)', [
          ...[entryId, position, name.slice(0, 1).toUpperCase() + name.slice(1)],
          ...[q.quantity, q.unit_label, q.unit_amount, origin],
        ]);
    }
    return entryId;
  });
