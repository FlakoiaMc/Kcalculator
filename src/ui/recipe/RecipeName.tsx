import { useRef } from 'react';
import { setRecipe, type Recipe } from '../../db/recipes.ts';
import { TitleField } from '../kit/index.ts';
import { write } from '../live.ts';

/** Le nom d'une recette, jamais vide : effacé, il rend celui d'avant la frappe, et non sa dernière lettre. */
export function RecipeName({ recipe: { id, name } }: { recipe: Recipe }) {
  const before = useRef(name);
  const save = async (typed: string) => {
    const kept = typed.trim() ? typed : before.current;
    await write((db) => setRecipe(db, id, { name: kept }));
    if (kept !== typed) throw new Error('nom vide'); // le champ, une fois quitté, montre le nom de la base
  };
  return (
    <div onFocus={() => (before.current = name)}>
      <TitleField label="Nom" value={name} onChange={save} placeholder="Nom de la recette" />
    </div>
  );
}
