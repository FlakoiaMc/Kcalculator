import { memo, useMemo, useState } from 'react';
import { PER } from '../../core/foodForm.ts';
import { fmtKcal } from '../../core/format.ts';
import { fmtQuantity, quantityToAdd } from '../../core/measure.ts';
import { factor } from '../../core/nutrition.ts';
import { prepare, stateOf } from '../../core/search.ts';
import type { FoodItem } from '../../core/types.ts';
import { quantitiesToAdd } from '../../db/foods.ts';
import { recipeItems, type RecipeItem } from '../../db/recipes.ts';
import { useFoods, useFoodsNote } from '../foods.ts';
import { Badge, EmptyState, List, Row, Section, Segments } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { openSheet, push } from '../nav.ts';
import { addAndStay, addPortionAndStay, newRecipe, pick } from './add.ts';
import styles from './Add.module.css';
import { Detail, isPhrase, PhotoNote } from './Detail.tsx';
import { foodMenu } from './foodMenu.ts';
import { FoodList, FoodRow } from './FoodRow.tsx';
import rowStyles from './FoodRow.module.css';
import { Online } from './Online.tsx';
import { useProducts, type PackAnswer } from './products.ts';
import { recentKeys } from './recent.ts';
import { recipeMenu } from './recipeMenu.ts';
import { isRecipe, listOf, searchable, sortItems, type Item, type Tab } from './results.ts';

const NONE: FoodItem[] = [];

const TABS: { value: Tab; label: string }[] = [
  { value: 'recent', label: 'Récents' },
  { value: 'favorites', label: 'Favoris' },
  { value: 'recipes', label: 'Recettes' },
  { value: 'own', label: 'Mes aliments' },
];
const TITLES: Record<Tab, string> = { recent: 'Déjà utilisés', favorites: 'Favoris', recipes: 'Recettes', own: 'Mes aliments' };
/** Chaque liste vide dit comment la remplir. */
const NOTHING: Record<Tab, string> = {
  recent: "Tape le nom d'un aliment.",
  favorites: "Aucun favori. Touche ⋯ à côté d'un aliment, puis «\u00a0Mettre en favori\u00a0».",
  recipes: 'Aucune recette. Crées-en une, ou ouvre un repas noté et touche «\u00a0Enregistrer comme recette\u00a0».',
  own: "Aucun aliment à toi. Crée celui que la recherche ne trouve pas, d'après son emballage.",
};

interface ResultsProps {
  query: string;
  /** On choisit l'aliment d'une ligne, qui garde son poids. */
  replacing: boolean;
  /** Des aliments seulement : pour changer une ligne, ou remplir une recette. */
  foodsOnly: boolean;
  /** L'entrée en cours. */
  entryId?: number;
}

/**
 * Champ vide : quatre listes au choix. Sinon « Déjà utilisés », les réponses, « Produits », « Détailler avec l'IA », en tête
 * pour une phrase, « Produits en ligne », puis « Créer », toujours dernier (A12).
 */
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
  const [tab, setTab] = useState<Tab>('recent');
  const searching = query.trim() !== '';
  const { used, others } = index && noted ? sortItems(query, index, noted.recent) : { used: [], others: [] };
  const listed = !searching && tab !== 'recent' && index && noted ? listOf(tab, index, noted.recent) : [];
  const found = [...used, ...others];
  const { products, settled } = useProducts(query);
  // Déjà dans food : montré plus haut, ou, s'il répond au-delà du vingtième, ici avec sa fiche. Jamais deux fois.
  const offered = products.flatMap<PackAnswer | FoodItem>((product) => {
    if (product.foodId === undefined) return [product];
    if (found.some((item) => !isRecipe(item) && item.id === product.foodId)) return [];
    return foods?.find(({ item }) => item.id === product.foodId)?.item ?? NONE;
  });
  const ids = [...found, ...listed, ...offered].flatMap((item) => ('code' in item || isRecipe(item) ? [] : item.id));
  const quantities = useLive((db) => quantitiesToAdd(db, ids), [ids.join()]);

  const row = (item: Item) => (isRecipe(item) ? recipeRow(item) : foodRow(item));
  const recipeRow = (item: RecipeItem) => (
    <FoodRow
      key={`recipe ${item.id}`}
      name={item.name}
      icon="recipe"
      quantity="1 portion"
      kcal={portionKcal(item)}
      onPress={() => openSheet({ name: 'portion', recipeId: item.id, ...(entryId && { entryId }) })}
      onAdd={() => void addPortionAndStay(item.id)}
      menu={recipeMenu(item)}
    />
  );
  const foodRow = (item: FoodItem | PackAnswer) => {
    const packed = 'code' in item;
    const food = packed ? { code: item.code } : item.id;
    const quantity = !replacing && (packed ? quantityToAdd(item.basis, positioned(item.units)) : quantities?.get(item.id));
    return (
      <FoodRow
        key={packed ? `pack ${item.code}` : item.id}
        name={item.name}
        state={stateOf(item.label)}
        tags={
          !packed &&
          item.quality_note && (
            <span className={styles.doubt}>
              <Badge icon="warning">valeurs douteuses</Badge>
            </span>
          )
        }
        brand={item.brand}
        per={`${fmtKcal(item.kcal)} pour ${PER[item.basis]}`}
        {...(quantity && {
          same: factor({ ...quantity, basis: item.basis }) === 1,
          quantity: fmtQuantity(quantity, item.basis),
          kcal: fmtKcal(item.kcal === null ? null : item.kcal * factor({ ...quantity, basis: item.basis })),
        })}
        onPress={() => void pick(food)}
        onAdd={!replacing && (() => void addAndStay(food))}
        {...(!packed && { menu: foodMenu(item) })}
      />
    );
  };

  const asked = query.trim();
  const empty = searchable(query) ? `Rien pour “${asked}”.` : NOTHING.recent;
  const text = note || (noted && settled && searching && !found.length && !offered.length ? empty : '');
  const phrase = isPhrase(asked);
  if (!searching) {
    const list = tab === 'recent' ? used : listed;
    return (
      <>
        <div className={styles.tabs}>
          <Segments label="Liste" options={foodsOnly ? TABS.filter(({ value }) => value !== 'recipes') : TABS} value={tab} onChange={setTab} />
        </div>
        {note && <EmptyState text={note} />}
        {!note && noted && !list.length && <EmptyState text={NOTHING[tab]} />}
        {list.length > 0 && (
          <section>
            <h2 className={rowStyles.spoken}>{TITLES[tab]}</h2>
            <FoodList>{list.map(row)}</FoodList>
          </section>
        )}
        {tab === 'recipes' && (
          <List>
            <Row title="Créer une recette" icon="plus" onPress={() => void newRecipe('Nouvelle recette')} />
          </List>
        )}
        {tab === 'own' && (
          <List>
            <Row title="Créer un aliment" icon="plus" onPress={() => push({ name: 'food' })} />
          </List>
        )}
      </>
    );
  }
  return (
    <>
      {phrase && !foodsOnly && <Detail query={asked} />}
      {text && <EmptyState text={text} />}
      {used.length > 0 && (
        <Section title="Déjà utilisés">
          <FoodList>{used.map(row)}</FoodList>
        </Section>
      )}
      {others.length > 0 && (
        <Section title="Résultats">
          <FoodList>{others.map(row)}</FoodList>
        </Section>
      )}
      {searchable(query) && (
        <>
          {offered.length > 0 && (
            <Section title="Produits">
              <FoodList>{offered.map(foodRow)}</FoodList>
            </Section>
          )}
          {!foodsOnly && !phrase && <Detail query={asked} />}
          {!foodsOnly && <PhotoNote query={asked} />}
          <Online key={asked} query={asked} replacing={replacing} />
          <List>
            <Row title={`Créer “${asked}”`} icon="plus" onPress={() => push({ name: 'food', seedName: asked })} />
            {!foodsOnly && (
              <Row title={`Créer la recette “${asked}”`} icon="recipe" onPress={() => void newRecipe(asked)} />
            )}
          </List>
        </>
      )}
    </>
  );
});

/** Dans l'ordre où l'emballage les donne, comme une fois le produit recopié. */
const positioned = (units: PackAnswer['units']) => units.map((unit, position) => ({ ...unit, position }));

/** Une valeur inconnue se dit (règle 3) : « au moins 600 kcal », ou « ? kcal » quand rien n'est connu. */
function portionKcal({ kcal, kcal_unknown }: RecipeItem): string {
  if (!kcal_unknown) return fmtKcal(kcal);
  return kcal ? `au moins ${fmtKcal(kcal)}` : fmtKcal(null);
}
