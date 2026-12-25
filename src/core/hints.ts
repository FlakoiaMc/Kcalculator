/**
 * Les pistes (S23) : ce qui rapprocherait d'un repère manqué, et la recette qui le fait.
 * Aucune ne dit de manger moins ni de sauter un repas : ce qui dépasse un repère se remplace.
 */
import type { Marker, MarkerKey } from './diet.ts';
import type { Category, Kind } from './dish.ts';
import type { Family } from './family.ts';
import { fmt, plural } from './format.ts';
import { NOT_OFFERED } from './suggestions.ts';

export interface Hint {
  /** Le repère manqué. */
  key: MarkerKey;
  /** « Légumes secs : + 1 repas » */
  text: string;
  /** Sa recette, pour une part : une de ces familles au moins, à ce poids servi ou plus… */
  brings: Readonly<Partial<Record<Family, number>>>;
  /** …et aucune de celles-ci. */
  without: readonly Family[];
  /** Ses calories, au plus : un tiers du budget. null : pas de cible, pas de plafond. */
  kcal: number | null;
  /** « Low FODMAP strict » est allumé. */
  strict: boolean;
  /** Une portion d'un aliment, à défaut de recette. `code` : sa fiche Ciqual. */
  food: { name: string; code: string; grams: number };
}

/** Ce qu'une piste lit d'une recette, pour une part. */
export interface HintCard {
  kind: Kind | null;
  /** null : inconnues. */
  kcal: number | null;
  /** Grammes servis, par famille. */
  grams: Readonly<Partial<Record<Family, number>>>;
  categories: readonly Category[];
}

type Step = Pick<Hint, 'brings' | 'food'>;

const INSTEAD: Step = { brings: { fish: 50, poultry: 50, legume: 75 }, food: { name: 'Poulet', code: '36018', grams: 100 } };

/** Une portion au sens de S22. Les aliments sont admis par « Low FODMAP strict », sauf les lentilles. */
const STEPS: Record<MarkerKey, Step> = {
  vegetable: { brings: { vegetable: 80 }, food: { name: 'Carotte', code: '20009', grams: 80 } },
  fruit: { brings: { fruit: 80 }, food: { name: 'Orange', code: '13034', grams: 80 } },
  legume: { brings: { legume: 75 }, food: { name: 'Lentilles', code: '20360', grams: 75 } },
  // 120 kcal pèsent de 35 g, en flocons d'avoine, à 80 g, en quinoa cuit.
  whole_grain: { brings: { whole_grain: 35 }, food: { name: 'Quinoa', code: '9341', grams: 80 } },
  nut: { brings: { nut: 30 }, food: { name: 'Noix', code: '15005', grams: 30 } },
  fish: { brings: { fish: 50 }, food: { name: 'Sardines', code: '26034', grams: 50 } },
  olive_oil: { brings: { olive_oil: 5 }, food: { name: "Huile d'olive", code: '17270', grams: 10 } },
  red_meat: INSTEAD,
  cold_cuts: INSTEAD,
};
/** Le seul légume sec courant qu'admet fodmap.csv, sous son plafond de 40 g. */
const STRICT_LEGUME = { name: 'Pois chiches en boîte, rincés', code: '20532', grams: 40 };

type Missed = Marker & { value: number };
const isMissed = (marker: Marker): marker is Missed => marker.reached === false && marker.value !== null;

function changeOf({ key, value, goal, most }: Missed): string {
  if (most) return `${fmt(value - goal)}\u00a0g à remplacer`;
  if (key === 'olive_oil') return "à la place d'une autre graisse";
  const more = Math.ceil(goal - value);
  const unit = key === 'nut' ? plural(more, 'poignée') : key === 'fish' || key === 'legume' ? 'repas' : 'par jour';
  return `+\u00a0${more} ${unit}`;
}

interface Asked {
  budget: number | null;
  strict: boolean;
  /** Ni viande ni poisson sur la période : le poisson ne se propose pas. */
  vegetarian?: boolean;
}

/** Deux au plus, les repères manqués de plus loin en part du repère. Un repère qui ne se juge pas n'en donne pas. */
export function hints(markers: readonly Marker[], { budget, strict, vegetarian = false }: Asked): Hint[] {
  const missed = markers.filter(isMissed).filter(({ key }) => !(vegetarian && key === 'fish'));
  const over = missed.filter(({ most }) => most).map(({ key }) => key);
  const distance = ({ value, goal }: Missed) => Math.abs(value - goal) / goal;
  return missed
    .toSorted((a, b) => distance(b) - distance(a))
    .slice(0, 2)
    .map((marker) => {
      const { key, label, most } = marker;
      return {
        ...{ key, text: `${label}\u00a0: ${changeOf(marker)}`, strict, kcal: budget === null ? null : budget / 3 },
        ...STEPS[key],
        ...(strict && key === 'legume' ? { food: STRICT_LEGUME } : {}),
        without: most ? ['red_meat', 'cold_cuts'] : key === 'olive_oil' ? ['other_fat', ...over] : over,
      };
    });
}


/** La première recette de la liste qui convient, de saison d'abord. `taken` : celle de l'autre piste. null : proposer `hint.food`. */
export function pick<C extends HintCard>(cards: readonly C[], hint: Hint, taken: C | null = null): C | null {
  const brings = Object.entries(hint.brings) as [Family, number][];
  const fit = cards.filter(
    (card) =>
      card !== taken &&
      !NOT_OFFERED.includes(card.kind) &&
      card.kcal !== null &&
      card.kcal <= (hint.kcal ?? Infinity) &&
      (!hint.strict || card.categories.includes('low_fodmap')) &&
      brings.some(([family, grams]) => (card.grams[family] ?? 0) >= grams) &&
      !hint.without.some((family) => card.grams[family]),
  );
  return fit.find(({ categories }) => categories.includes('in_season')) ?? fit[0] ?? null;
}
