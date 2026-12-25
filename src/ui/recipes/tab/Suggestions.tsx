import { useMemo, type ReactNode } from 'react';
import { CATEGORY_LABELS } from '../../../core/categories.ts';
import type { Category, Dish } from '../../../core/dish.ts';
import { seasonal } from '../../../core/season.ts';
import { askedFor, moodOf, moodPlates, suggest, usedFirst, type Moment } from '../../../core/suggestions.ts';
import { useMoment } from '../../home/useMoment.ts';
import { cx, pastelStyle, Section } from '../../kit/index.ts';
import { useLibrary, type Library, type ShelfDish } from '../../library.ts';
import { useNav } from '../../nav.ts';
import { FoodPicture } from '../../picture/FoodPicture.tsx';
import { CATEGORY_TONES } from '../CategoryTags.tsx';
import { openResults, useFilterContext } from '../choice.ts';
import { DishPicture } from './DishPicture.tsx';
import { DishRow } from './DishRow.tsx';
import { pictureKey } from './season.ts';
import styles from './Tab.module.css';
import { monthName } from './words.ts';

/** Le jour, la section du moment et ce qui reste (R22). undefined : pas encore lu. */
function useNow(): Moment | undefined {
  const day = useNav((state) => state.today);
  const section = useMoment();
  const remaining = useFilterContext()?.remaining;
  return useMemo(() => (remaining === undefined ? undefined : { day, section, remaining }), [day, section, remaining]);
}

/** Les plats que l'appli propose : tous, ou avec « Low FODMAP strict » ceux qui passent, tels quels ou adaptés (R17). */
const proposed = ({ dishes, strict }: Library): Pick<Dish, 'lines'>[] =>
  strict ? dishes.flatMap((dish) => (dish.check?.ok ? [dish] : dish.adapted ? [dish.adapted.version.dish] : [])) : [...dishes];

/** Ce que l'onglet propose (R7) : la saison, les huit envies, et celle du jour. Une rangée vide ne se montre pas. */
export function Suggestions() {
  const library = useLibrary();
  const moment = useNow();
  const { cards, byRef, strict, tables } = library;
  const offer = useMemo(() => {
    if (!moment || !cards.length) return undefined;
    const row = (category: Category) => {
      const asked = askedFor(category, strict);
      return { category, asked, cards: suggest(cards, moment, asked) };
    };
    const names = tables ? seasonal(Number(moment.day.slice(5, 7)), tables.seasons) : [];
    return {
      foods: usedFirst(names, proposed(library)).map((name) => ({ name, key: pictureKey(name, tables!) })),
      season: row('in_season'),
      moods: moodPlates(cards, moment, strict),
      mood: row(moodOf(moment.day)),
    };
  }, [cards, moment, strict, tables]);
  if (!moment || !offer) return null;
  const { foods, season, moods, mood } = offer;
  const inSeason = `De saison en ${monthName(moment.day)}`;
  return (
    <>
      {(foods.length > 0 || season.cards.length > 0) && (
        <Section title={inSeason} aside={season.cards.length > 0 && <SeeAll title={inSeason} category="in_season" />}>
          <div className={styles.season}>
            {foods.length > 0 && <Foods foods={foods} />}
            {season.cards.length > 0 && <DishRow {...season} />}
          </div>
        </Section>
      )}
      <Section title="Selon ton envie">
        <Moods tiles={moods.map(({ mood, card }) => ({ mood, dish: card && byRef.get(card.ref) }))} />
      </Section>
      {mood.cards.length > 0 && (
        <Section title={CATEGORY_LABELS[mood.category]} aside={<SeeAll title={CATEGORY_LABELS[mood.category]} category={mood.category} />}>
          <DishRow {...mood} />
        </Section>
      )}
    </>
  );
}

/** Les résultats, filtrés comme la rangée. */
const SeeAll = ({ title, category }: { title: string; category: Category }): ReactNode => (
  <button type="button" className={styles.all} aria-label={`Tout voir : ${title}`} onClick={() => openResults({ categories: [category] })}>
    Tout voir
  </button>
);

/** Les fruits et légumes du mois ; chacun cherche les recettes qui en ont. */
const Foods = ({ foods }: { foods: readonly { name: string; key: string | null }[] }) => (
  <ul className={cx(styles.track, styles.foods)}>
    {foods.map((food) => (
      <li key={food.name}>
        <button type="button" className={styles.food} onClick={() => openResults({}, food.name)}>
          <span className={styles.round}>
            <FoodPicture food={food} size={42} />
          </span>
          {food.name}
        </button>
      </li>
    ))}
  </ul>
);

/** Les huit envies, chacune avec l'assiette d'une de ses recettes. */
const Moods = ({ tiles }: { tiles: readonly { mood: Category; dish: ShelfDish | undefined }[] }) => (
  <div className={styles.moods}>
    {tiles.map(({ mood, dish }) => (
      <button
        key={mood}
        type="button"
        className={styles.mood}
        style={pastelStyle(CATEGORY_TONES[mood])}
        onClick={() => openResults({ categories: [mood] })}
      >
        {CATEGORY_LABELS[mood]}
        <span className={styles.plate}>{dish && <DishPicture dish={dish} size={80} />}</span>
      </button>
    ))}
  </div>
);
