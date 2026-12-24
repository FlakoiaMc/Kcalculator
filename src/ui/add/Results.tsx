import { memo, useMemo } from 'react';
import { PER } from '../../core/foodForm.ts';
import { fmtKcal } from '../../core/format.ts';
import { fmtQuantity } from '../../core/measure.ts';
import { prepare, stateOf } from '../../core/search.ts';
import type { FoodItem } from '../../core/types.ts';
import { quantitiesToAdd } from '../../db/foods.ts';
import { recipeItems, type RecipeItem } from '../../db/recipes.ts';
import { useFoods, useFoodsNote } from '../foods.ts';
import { ActionRow, Badge, EmptyState, Icon, IconButton, List, Row, Section, StateTag } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { openSheet, push } from '../nav.ts';
import { addAndStay, addPortionAndStay, newRecipe, pick } from './add.ts';
import styles from './Add.module.css';
import { Detail } from './Detail.tsx';
import { foodMenu } from './foodMenu.ts';
import { Online } from './Online.tsx';
import { recentKeys } from './recent.ts';
import { recipeMenu } from './recipeMenu.ts';
import { isRecipe, searchable, sortItems, type Item } from './results.ts';

interface ResultsProps {
  query: string;
  /** On choisit l'aliment d'une ligne, qui garde son poids. */
  replacing: boolean;
  /** Des aliments seulement : pour changer une ligne, ou remplir une recette. */
  foodsOnly: boolean;
  /** L'entrée en cours. */
  entryId?: number;
}

/** « Déjà utilisés », les réponses, « Détailler avec l'IA », « Produits en ligne », puis « Créer », toujours dernier (A12). */
export const Results = memo(function Results({ query, replacing, foodsOnly, entryId }: ResultsProps) {
  const foods = useFoods();
  const note = useFoodsNote();
  const noted = useLive(
    async (db) => ({ recent: await recentKeys(db), recipes: foodsOnly ? [] : await recipeItems(db) }),
    [foodsOnly],
  );
  const index = useMemo(
    () => foods && noted && [...foods, ...noted.recipes.map((recipe) => prepare<Item>(recipe))],
    [foods, noted],
  );
  const { used, others } = index && noted ? sortItems(query, index, noted.recent) : { used: [], others: [] };
  const found = [...used, ...others];
  const ids = found.flatMap((item) => (isRecipe(item) ? [] : item.id));
  const quantities = useLive((db) => quantitiesToAdd(db, ids), [ids.join()]);

  const row = (item: Item) => (isRecipe(item) ? recipeRow(item) : foodRow(item));
  const recipeRow = (item: RecipeItem) => (
    <Row
      key={`recipe ${item.id}`}
      title={item.name}
      leading={<Icon name="recipe" />}
      detail={`1 portion · ${portionKcal(item)}`}
      onPress={() => openSheet({ name: 'portion', recipeId: item.id, ...(entryId && { entryId }) })}
      trailing={
        <IconButton label={`Ajouter ${item.name}`} icon="plus" tone="fill" onPress={() => void addPortionAndStay(item.id)} />
      }
      menu={recipeMenu(item)}
    />
  );
  const foodRow = (item: FoodItem) => {
    const quantity = quantities?.get(item.id);
    return (
      <Row
        key={item.id}
        title={item.name}
        tags={
          <>
            <StateTag state={stateOf(item.label)} />
            {item.quality_note && (
              <span className={styles.doubt}>
                <Badge icon="warning">valeurs douteuses</Badge>
              </span>
            )}
          </>
        }
        detail={
          <>
            {item.brand && <span>{item.brand} </span>}
            <span>
              {fmtKcal(item.kcal)} pour {PER[item.basis]}
            </span>
          </>
        }
        note={!replacing && quantity && fmtQuantity(quantity, item.basis)}
        onPress={() => void pick(item.id)}
        trailing={
          !replacing && (
            <IconButton label={`Ajouter ${item.name}`} icon="plus" tone="fill" onPress={() => void addAndStay(item.id)} />
          )
        }
        menu={foodMenu(item)}
      />
    );
  };

  const asked = query.trim();
  const empty = searchable(query) ? `Rien pour “${asked}”.` : "Tape le nom d'un aliment.";
  const text = note || (noted && !found.length ? empty : '');
  return (
    <>
      {text && <EmptyState text={text} />}
      {used.length > 0 && (
        <Section title="Déjà utilisés">
          <List>{used.map(row)}</List>
        </Section>
      )}
      {others.length > 0 && (
        <Section title="Résultats">
          <List>{others.map(row)}</List>
        </Section>
      )}
      {searchable(query) && (
        <>
          {!foodsOnly && <Detail query={asked} />}
          <Online key={asked} query={asked} replacing={replacing} />
          <List>
            <ActionRow label={`Créer “${asked}”`} icon="plus" onPress={() => push({ name: 'food', seedName: asked })} />
            {!foodsOnly && (
              <ActionRow label={`Créer la recette “${asked}”`} icon="recipe" onPress={() => void newRecipe(asked)} />
            )}
          </List>
        </>
      )}
    </>
  );
});

/** Une valeur inconnue se dit (règle 3) : « au moins 600 kcal », ou « ? kcal » quand rien n'est connu. */
function portionKcal({ kcal, kcal_unknown }: RecipeItem): string {
  if (!kcal_unknown) return fmtKcal(kcal);
  return kcal ? `au moins ${fmtKcal(kcal)}` : fmtKcal(null);
}
