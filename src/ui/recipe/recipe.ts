import { useEffect } from 'react';
import { entryName } from '../../core/entryName.ts';
import type { Quantity } from '../../core/types.ts';
import {
  deleteRecipe, recipeView, removeRecipeLine, restoreRecipe, setRecipeQuantity, type RecipeLine,
} from '../../db/recipes.ts';
import { useDraft } from '../drafts.ts';
import { useLayer } from '../layer.ts';
import { write } from '../live.ts';
import { useNav } from '../nav.ts';
import { toast } from '../toast.ts';

type LineId = Pick<RecipeLine, 'id' | 'recipe_id'>;

export const setLine = ({ id, recipe_id }: LineId, next: (now: Quantity) => Quantity) =>
  write(async (db) => {
    const now = (await recipeView(db, recipe_id))?.lines.find((line) => line.id === id);
    if (now) await setRecipeQuantity(db, id, next(now));
  });

/** Agit tout de suite ; « Annuler » rétablit à l'identique (J15). Un second toucher ne trouve plus la ligne. */
export async function deleteRecipeLine({ id, recipe_id, name }: LineId & { name: string }): Promise<void> {
  const before = await write(async (db) => {
    const there = (await recipeView(db, recipe_id))?.lines.some((line) => line.id === id);
    return there ? removeRecipeLine(db, id) : null;
  });
  if (before) toast(`${entryName('', [name])} supprimé`, () => write((db) => restoreRecipe(db, before)));
}

/**
 * Quittée sans ligne, une recette disparaît. Interrompue avant sa première ligne, elle se rouvre au lancement (D4) :
 * sinon elle resterait vide dans la recherche. `empty` : undefined tant qu'elle n'est pas lue.
 */
export function useEmptyRecipe(recipeId: number, empty: boolean | undefined): void {
  const { id, leaving } = useLayer();
  const [, setDraft] = useDraft('draft.recipe', false);
  useEffect(() => {
    if (empty !== undefined && !leaving) setDraft(empty);
  }, [empty]);
  useEffect(() => {
    if (leaving) return;
    return () => {
      if (useNav.getState().layers.some((layer) => layer.id === id)) return;
      // Relue ici : l'écran n'a peut-être pas encore vu le dernier ajout.
      void write(async (db) => {
        if ((await recipeView(db, recipeId))?.lines.length === 0) await deleteRecipe(db, recipeId);
      });
    };
  }, [id, leaving, recipeId]);
}
