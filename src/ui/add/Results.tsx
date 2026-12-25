import { memo, useMemo, useState } from 'react';
import { fmtKcal, plural } from '../../core/format.ts';
import { quantitiesToAdd, type FoodCard } from '../../db/foods.ts';
import { recentDishes, recents, type Noted } from '../../db/recent.ts';
import { ownId } from '../dish/log.ts';
import { useFoods, useFoodsNote } from '../foods.ts';
import { sumText } from '../home/amounts.ts';
import { Button, EmptyState, List, Row, Section, Segments } from '../kit/index.ts';
import { loadLibrary, useLibrary, type ShelfDish } from '../library.ts';
import { useLive } from '../live.ts';
import { push, useNav } from '../nav.ts';
import { pastelOf } from '../picture/MealPicture.tsx';
import { addMealAndStay, newRecipe, pickMeal } from './add.ts';
import styles from './Add.module.css';
import { Detail, isPhrase, PhotoNote } from './Detail.tsx';
import { dishesFor } from './dishes.ts';
import { DishRow } from './DishRow.tsx';
import { FoodList, FoodRow } from './FoodRow.tsx';
import rowStyles from './FoodRow.module.css';
import { ItemRow } from './ItemRow.tsx';
import { Online } from './Online.tsx';
import { useProducts, type PackAnswer } from './products.ts';
import { whenText } from './recent.ts';
import { mealMenu } from './recipeMenu.ts';
import { listOf, recentsOf, searchable, sortItems, type Recent, type Tab } from './results.ts';
import { MealThumb } from './Thumb.tsx';

const TABS: { value: Tab; label: string }[] = [
  { value: 'recent', label: 'Récents' },
  { value: 'favorites', label: 'Favoris' },
  { value: 'recipes', label: 'Recettes' },
  { value: 'own', label: 'Mes aliments' },
];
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
  /** Des aliments seulement, ni recettes, ni plats : pour changer une ligne, ou remplir une recette. */
  foodsOnly: boolean;
}

/** Champ vide : quatre listes au choix. Sinon, les réponses. */
export const Results = memo(function Results({ query, ...how }: ResultsProps) {
  const noted = useLive(recents, []);
  const [tab, setTab] = useState<Tab>('recent');
  return query.trim() ? <Answers query={query} noted={noted} {...how} /> : <Lists tab={tab} onTab={setTab} noted={noted} {...how} />;
});

const NO_ONE: readonly number[] = [];
/** Les aliments notés un à un, le dernier d'abord. */
const useNotedFoods = (noted: readonly Noted[] | undefined) =>
  useMemo(() => noted?.flatMap(({ kind, id }) => (kind === 'food' ? [id] : [])) ?? NO_ONE, [noted]);

const isOwn = (dish: ShelfDish) => ownId(dish) !== null;

// ------------------------------------------------------------------ Champ vide

interface ListsProps extends Omit<ResultsProps, 'query'> {
  tab: Tab;
  onTab: (tab: Tab) => void;
  noted: readonly Noted[] | undefined;
}

function Lists({ tab, onTab, noted, replacing, foodsOnly }: ListsProps) {
  const foods = useFoods();
  const note = useFoodsNote();
  const { dishes, byRef, stars, strict, state, tables } = useLibrary();
  const today = useNav((nav) => nav.today);
  const recentIds = useNotedFoods(noted);
  const mine = useMemo(() => (foodsOnly ? null : dishes.filter(isOwn)), [dishes, foodsOnly]);
  const rows = useMemo((): Recent[] => {
    if (!foods || !noted) return [];
    if (tab === 'recent') return recentsOf(noted, foods, stars, mine);
    const recipes = (refs: readonly { ref: string }[]) => refs.map(({ ref }): Recent => ({ kind: 'recipe', ref }));
    if (tab === 'recipes') return recipes(mine ?? []);
    const own = listOf(tab, foods, recentIds).map((food): Recent => ({ kind: 'food', food }));
    if (tab === 'own' || !mine) return own;
    // Les étoilées de la bibliothèque ne se recopient pas : après les aliments et mes recettes, la dernière notée d'abord (R12).
    const theirs = [...stars].flatMap((ref) => dishes.find((dish) => dish.ref === ref && !isOwn(dish)) ?? []);
    return [...own, ...recipes(mine.filter(({ ref }) => stars.has(ref))), ...recipes(theirs)];
  }, [tab, foods, noted, recentIds, stars, mine, dishes]);

  const foodIds = rows.flatMap((row) => (row.kind === 'food' ? [row.food.id] : []));
  const mealIds = rows.flatMap((row) => (row.kind === 'entry' ? [row.id] : []));
  const quantities = useLive((db) => quantitiesToAdd(db, foodIds), [foodIds.join()]);
  const meals = useLive((db) => recentDishes(db, mealIds), [mealIds.join()]);

  const rowOf = (row: Recent) => {
    if (row.kind === 'food') return <ItemRow key={`food ${row.food.id}`} item={row.food} replacing={replacing} quantity={quantities?.get(row.food.id)} />;
    if (row.kind === 'recipe') {
      const dish = byRef.get(row.ref);
      return dish && <DishRow key={row.ref} dish={dish} strict={strict} starred={stars.has(row.ref)} />;
    }
    const view = meals?.find(({ entry }) => entry.id === row.id);
    if (!view) return null;
    const { entry, title, total, lines } = view;
    return (
      <FoodRow
        key={`entry ${row.id}`}
        name={title}
        whole
        picture={<MealThumb view={view} />}
        pastel={pastelOf(entry.id)}
        quantity={`${lines.length} ${plural(lines.length, 'aliment')}`}
        kcal={sumText(fmtKcal, total.kcal, total.kcal_unknown, lines.length)}
        brand={whenText(entry.day, entry.meal, today)}
        onPress={() => void pickMeal(row.id)}
        onAdd={() => void addMealAndStay(row.id)}
        menu={mealMenu(view, row.ref ? byRef.get(row.ref) : undefined, !!row.ref && stars.has(row.ref))}
      />
    );
  };

  const read = tables !== null || state !== 'loading'; // mes recettes et mes étoiles sont lues
  const absent = tab === 'favorites' && !foodsOnly && state === 'waiting' && [...stars].some((ref) => !byRef.has(ref));
  const empty = noted && !rows.length && !absent && (read || foodsOnly || tab === 'recent' || tab === 'own');
  return (
    <>
      <div className={styles.tabs}>
        <Segments label="Liste" options={foodsOnly ? TABS.filter(({ value }) => value !== 'recipes') : TABS} value={tab} onChange={onTab} />
      </div>
      {note && <EmptyState text={note} />}
      {!note && empty && <EmptyState text={NOTHING[tab]} />}
      {rows.length > 0 && (meals || !mealIds.length) && (
        <section>
          <h2 className={rowStyles.spoken}>{TABS.find(({ value }) => value === tab)!.label}</h2>
          <FoodList>{rows.map(rowOf)}</FoodList>
        </section>
      )}
      {absent && (
        <EmptyState text="Les recettes se chargent une fois, avec du réseau.">
          <Button onPress={() => void loadLibrary()}>Réessayer</Button>
        </EmptyState>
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

// -------------------------------------------------------------------- Réponses

/**
 * « Détailler » en tête pour une phrase ; « Aliment par aliment » et « Aliments et produits », dans l'ordre d'A18 ; puis une photo, les produits en
 * ligne et « Créer », toujours dernier (A12).
 */
function Answers({ query, noted, replacing, foodsOnly }: ResultsProps & { noted: readonly Noted[] | undefined }) {
  const foods = useFoods();
  const note = useFoodsNote();
  const { index, byRef, stars, strict } = useLibrary();
  const recentIds = useNotedFoods(noted);
  const { used, others, dishesFirst } = useMemo(() => sortItems(query, foods ?? [], recentIds), [query, foods, recentIds]);
  const dishes = useMemo(() => (foodsOnly ? [] : dishesFor(query, { index, byRef, strict })), [query, foodsOnly, index, byRef, strict]);
  const { products, settled } = useProducts(query);
  const found = [...used, ...others];
  // Déjà dans food : montré plus haut, ou, s'il répond au-delà du vingtième, ici avec sa fiche. Jamais deux fois.
  const offered = products.flatMap((product): (PackAnswer | FoodCard)[] => {
    if (product.foodId === undefined) return [product];
    if (found.some(({ id }) => id === product.foodId)) return [];
    return foods?.flatMap(({ item }) => (item.id === product.foodId ? [item] : [])) ?? [];
  });
  const ids = [...found, ...offered].flatMap((item) => ('code' in item ? [] : [item.id]));
  const quantities = useLive((db) => quantitiesToAdd(db, ids), [ids.join()]);

  const asked = query.trim();
  const phrase = isPhrase(asked);
  const empty = searchable(query) ? `Rien pour “${asked}”.` : NOTHING.recent;
  const nothing = !found.length && !offered.length;
  const text = note || (noted && settled && nothing && !dishes.length ? empty : '');
  const list = (label: string, items: readonly (FoodCard | PackAnswer)[]) =>
    items.length > 0 && (
      <FoodList label={label}>
        {items.map((item) => (
          <ItemRow
            key={'code' in item ? `pack ${item.code}` : item.id}
            item={item}
            replacing={replacing}
            quantity={'code' in item ? undefined : quantities?.get(item.id)}
            big
          />
        ))}
      </FoodList>
    );
  const items = !nothing && (
    <Section title="Aliments et produits">
      <div className={styles.group}>
        {list('Déjà utilisés', used)}
        {list('Résultats', others)}
        {searchable(query) && list('Produits', offered)}
      </div>
    </Section>
  );
  const detail = !foodsOnly && <Detail query={asked} />;
  const recipes = dishes.length > 0 && (
    <Section title="Aliment par aliment">
      <div className={styles.group}>
        <FoodList>
          {dishes.map((dish) => (
            <DishRow key={dish.ref} dish={dish} strict={strict} starred={stars.has(dish.ref)} big />
          ))}
        </FoodList>
        {!phrase && detail}
      </div>
    </Section>
  );
  return (
    <>
      {phrase && detail}
      {text && <EmptyState text={text} />}
      {dishesFirst ? recipes : items}
      {dishesFirst ? items : recipes}
      {searchable(query) && (
        <>
          {!phrase && !recipes && detail}
          {!foodsOnly && <PhotoNote query={asked} />}
          <Online key={asked} query={asked} replacing={replacing} />
          <List>
            <Row title={`Créer “${asked}”`} icon="plus" onPress={() => push({ name: 'food', seedName: asked })} />
            {!foodsOnly && <Row title={`Créer la recette “${asked}”`} icon="recipe" onPress={() => void newRecipe(asked)} />}
          </List>
        </>
      )}
    </>
  );
}
