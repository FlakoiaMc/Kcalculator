/**
 * Vocabulaire commun (PRD, parties 4 et 14). Aucune logique ici.
 * Les champs portent le nom des colonnes de schema.sql : une ligne lue en base est déjà du bon type.
 */

export const NUTRIENTS = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugars', 'salt'] as const;
export type Nutrient = (typeof NUTRIENTS)[number];

/** Valeurs pour 100 g, 100 ml ou 1 pièce, selon `basis`. null = inconnue, jamais zéro (règle 3). */
export type Values = Record<Nutrient, number | null>;

export type Basis = 'g' | 'ml' | 'piece';

export const MEALS = ['breakfast', 'lunch', 'snack', 'dinner'] as const;
export type Meal = (typeof MEALS)[number];

export type FoodSource = 'ciqual' | 'off' | 'personal';

export type UnitKind =
  | 'piece'
  | 'tranche'
  | 'cuillere_a_soupe'
  | 'cuillere_a_cafe'
  | 'verre'
  | 'bol'
  | 'poignee'
  | 'autre';

/** Une mise à jour de la base ne touche jamais une mesure 'user'. */
export type UnitOrigin = 'reference' | 'package' | 'user';

/** 'user' : saisie ou modifiée à la main. 'given', 'seen', 'assumed' : donnée, vue ou supposée par l'IA. */
export type LineOrigin = 'user' | 'given' | 'seen' | 'assumed';

/** Une mesure propre à un aliment : 1 tomate = 120 g. `amount` est en g, ml ou pièces selon la fiche. */
export interface FoodUnit {
  label: string;
  kind: UnitKind;
  amount: number;
  position: number;
  origin: UnitOrigin;
}

/** Une unité proposée à l'écran : `amount` est ce que vaut une unité, en g, ml ou pièces. */
export interface Unit {
  label: string;
  amount: number;
}

/** Ce que lit la recherche (A8). `group` et `subgroup` sont ceux de Ciqual. */
export interface Searchable {
  label: string;
  group: string | null;
  subgroup: string | null;
}

/** Une fiche à jour, corrections comprises (vue food_current). */
export interface Food extends Values {
  id: number;
  source: FoodSource;
  source_code: string | null;
  name: string;
  brand: string | null;
  food_group: string | null;
  food_subgroup: string | null;
  basis: Basis;
  quality_note: string | null;
  is_favorite: 0 | 1;
  corrections: number;
}

/** Un aliment tel que la recherche le lit et l'affiche. `label` : « nom, marque ». */
export interface FoodItem
  extends Searchable,
    Pick<Food, 'id' | 'source' | 'name' | 'brand' | 'basis' | 'kcal' | 'is_favorite' | 'quality_note'> {}

/** Un aliment créé à la main (A12). null : champ laissé vide, valeur inconnue. */
export interface FoodInput extends Values {
  name: string;
  basis: Basis;
  unit: Unit | null;
}

/** Une quantité à l'écran : `quantity` × `unit_amount`, en g, ml ou pièces. « 2 œufs » = 2 × 50. */
export interface Quantity {
  quantity: number;
  unit_label: string;
  unit_amount: number;
}

/** Un aliment et sa quantité pour UNE portion de l'entrée, valeurs figées (table entry_line). */
export interface EntryLine extends Values, Quantity {
  id: number;
  entry_id: number;
  position: number;
  food_id: number | null;
  barcode: string | null;
  name: string;
  basis: Basis;
  origin: LineOrigin;
}

/** Une carte du journal (table entry). Sans aucune ligne : analyse en attente. */
export interface Entry {
  id: number;
  day: string;
  time: string;
  meal: Meal;
  name: string;
  portions: number;
  needs_review: 0 | 1;
  photo_file: string | null;
  created_at: string;
}

/** Un total et ce qu'il ignore. Un `*_unknown` au-dessus de zéro s'écrit « au moins » (J19). */
export type Totals = Record<Nutrient, number> & Record<`${Nutrient}_unknown`, number>;

/** Vue entry_total. `lines` = 0 : analyse en attente. */
export type EntryTotal = Totals &
  Pick<Entry, 'day' | 'time' | 'meal' | 'name' | 'portions' | 'needs_review'> & { entry_id: number; lines: number };

/** Vue day_total. Un jour sans entrée n'a pas de ligne dans la vue. */
export type DayTotal = Totals & { day: string; entries: number; pending: number };

/** Quatre nombres entiers et liés : 4 P + 9 L + 4 G = calories, à 2 près (C1). */
export interface Target {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}
