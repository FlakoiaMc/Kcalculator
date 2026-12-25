/**
 * Un plat vu par ses ingrédients, pour une part : ce que lisent les catégories, la saison, le low FODMAP et le frigo (partie 12).
 * Une recette de la bibliothèque, une des miennes ou celle d'un lien se ramènent toutes à cette forme. Aucune logique ici.
 */
import type { Family } from './family.ts';
import type { Values } from './types.ts';

/** Une ligne de data/ingredients.csv (R9). */
export interface Ingredient {
  /** Le nom chez TheMealDB, en minuscules. Il donne aussi l'image de l'aliment (A19). */
  key: string;
  name: string;
  /** L'aliment pour le frigo : « chicken thighs » et « chicken breast » sont « poulet » (F6). */
  base: string;
  /** Codes Ciqual, avant et après cuisson ; les mêmes si rien ne cuit. */
  raw: string;
  served: string;
  /** Grammes d'un ml, d'une pièce, de chaque mesure nommée ; null : cette mesure n'a pas de sens pour lui. */
  ml: number | null;
  piece: number | null;
  measures: Readonly<Record<string, number>>;
  /** Proposé d'office dans les placards (F5). */
  cupboard: boolean;
  /** Son nom dans saisons.json et dans fodmap.csv ; null : ni saison, ni classement. */
  season: string | null;
  fodmap: string | null;
}

/** Le genre d'une recette, tel qu'écrit dans data/recettes.csv. */
export const KINDS = ['plat', 'entrée', 'soupe', 'salade', 'accompagnement', 'petit-déjeuner', 'dessert', 'pain', 'sauce', 'boisson'] as const;
export type Kind = (typeof KINDS)[number];

export interface DishLine {
  name: string;
  /** null : la table ne connaît pas cet aliment (R23). Il n'est alors ni de saison, ni low FODMAP, et il manque au frigo. */
  ingredient: Ingredient | null;
  /** Poids pour une part, cru puis servi ; null : compté à la pièce, sans poids connu. */
  raw: number | null;
  grams: number | null;
  family: Family | null;
  /** Ce qu'apporte la ligne à une part. null : inconnu, jamais zéro (règle 3). */
  amounts: Values;
}

export interface Dish {
  title: string;
  /** null : la durée n'est pas connue. */
  minutes: number | null;
  /** null : une de mes recettes, sans genre. */
  kind: Kind | null;
  lines: readonly DishLine[];
}

/** Les dix catégories (R15), dans l'ordre du tableau du PRD. */
export const CATEGORIES = [
  'protein', 'fiber', 'light', 'vegetarian', 'fish', 'mediterranean', 'low_fodmap', 'in_season', 'quick', 'dessert',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Une ligne de fodmap.csv (R16). `cap` : grammes pour une part, au plus, quand le statut est « plafond ». */
export interface FodmapRule {
  name: string;
  status: 'oui' | 'plafond' | 'etiquette' | 'non';
  cap: number | null;
}

/** Une ligne de saisons.json : les mois de pleine saison, de 1 à 12 (R18). */
export type Seasons = Readonly<Record<string, readonly number[]>>;

/** Une ligne de echanges.csv (R17). `by` null : l'aliment se retire. `code` null : la fiche de l'aliment remplacé vaut aussi pour lui. */
export interface Swap {
  from: readonly string[];
  by: string | null;
  code: string | null;
  /** Poids du remplaçant pour une part ; null : celui de l'aliment remplacé. */
  grams: number | null;
  condition: string | null;
}
