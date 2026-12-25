import type { Family } from './family.ts';
import { fmt, fmtGrams, fmtKcal } from './format.ts';
import { baseUnit } from './measure.ts';
import { check } from './quality.ts';
import { fold } from './search.ts';
import { type Basis, type Food, type FoodInput, type FoodUnit, NUTRIENTS, type Values } from './types.ts';

/** La fiche en cours de saisie (A12). null : champ laissé vide. */
export interface FoodDraft {
  name: string;
  basis: Basis;
  values: Values;
  unit: { label: string; amount: number | null };
  /** Facultative (S17) ; null : aucune. */
  family: Family | null;
}

export interface FoodProblem {
  field: keyof Values | 'name' | 'unit';
  text: string;
}

/** Ce que décrivent les valeurs d'une fiche : « 100 g », « 1 pièce ». */
export const PER: Record<Basis, string> = { g: '100\u00a0g', ml: '100\u00a0ml', piece: '1\u00a0pièce' };

const LABELS: Record<keyof Values, string> = {
  kcal: 'Calories',
  protein: 'Protéines',
  carbs: 'Glucides',
  fat: 'Lipides',
  fiber: 'Fibres',
  sugars: 'Sucres',
  salt: 'Sel',
};
/** Au-delà, l'éditeur de quantité refuserait une seule mesure (J12). */
const LARGEST_UNIT: Record<Basis, number> = { g: 5000, ml: 5000, piece: 100 };
const BASE_NAMES = new Set((['g', 'ml', 'piece'] as const).map((basis) => fold(baseUnit(basis).label)));

/** Le premier empêchement à enregistrer (A12), ou null. */
export function foodProblem({ name, basis, unit, ...values }: FoodInput): FoodProblem | null {
  if (!name.trim()) return { field: 'name', text: 'Il manque le nom.' };
  for (const field of NUTRIENTS) {
    const max = field === 'kcal' ? (basis === 'piece' ? 5000 : 902) : basis === 'piece' ? 500 : 100;
    const most = field === 'kcal' ? fmtKcal(max) : fmtGrams(max);
    if ((values[field] ?? 0) > max) return { field, text: `${LABELS[field]} : ${most} au plus pour ${PER[basis]}.` };
  }
  const text = unit && unitProblem(unit, basis);
  return text ? { field: 'unit', text } : null;
}

const alreadyThere = (label: string) => `« ${label} » existe déjà : donne un autre nom à la mesure.`;

function unitProblem({ label, amount }: NonNullable<FoodInput['unit']>, basis: Basis): string | null {
  const name = label.trim();
  if (!name) return 'Donne un nom à la mesure : tranche, verre…';
  if (BASE_NAMES.has(fold(name))) return alreadyThere(name);
  const max = LARGEST_UNIT[basis];
  if (!(amount > 0)) return `Indique combien vaut 1 ${name}.`;
  return amount > max ? `Mesure : ${fmt(max)}\u00a0${basis === 'piece' ? 'pièces' : basis} au plus.` : null;
}

export const blankFood = (name: string): FoodDraft => ({
  name,
  basis: 'g',
  values: { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null },
  unit: { label: '', amount: null },
  family: null,
});

export function draftOf(food: Food, units: readonly FoodUnit[]): FoodDraft {
  const values = Object.fromEntries(NUTRIENTS.map((key) => [key, food[key]])) as Values;
  const { label, amount } = units.find(({ origin }) => origin === 'user') ?? { label: '', amount: null };
  return { name: food.name, basis: food.basis, values, unit: { label, amount }, family: food.family };
}

/**
 * L'empêchement à enregistrer une correction (P6). Une valeur d'origine laissée telle quelle passe toujours, même hors
 * bornes. `taken` : les mesures de la fiche, qu'une mesure ajoutée ne remplace pas.
 */
export function correctionProblem(input: FoodInput, original: Values, taken: readonly string[]): FoodProblem | null {
  const changed = Object.fromEntries(NUTRIENTS.map((key) => [key, input[key] === original[key] ? null : input[key]])) as Values;
  const label = input.unit?.label.trim();
  if (label && taken.some((other) => fold(other) === fold(label))) return { field: 'unit', text: alreadyThere(label) };
  return foodProblem({ ...input, ...changed });
}

/** `kcal` : la valeur proposée, quand les calories sont sans doute des kilojoules. */
export interface Doubt {
  text: string;
  kcal?: number;
}

const KJ_PER_KCAL = 4.184;
/** Les noms qu'emploie `check`. */
const CHECKED: Record<string, string> = {
  kcal: 'Calories',
  proteines: 'Protéines',
  glucides: 'Glucides',
  lipides: 'Lipides',
  fibres: 'Fibres',
  sucres: 'Sucres',
  sel: 'Sel',
  satures: 'Acides gras saturés',
};
/** Ce que `check` dit d'autre qu'une borne ou un manque. */
const SAID: Record<string, string> = {
  'sucres > glucides': 'Plus de sucres que de glucides.',
  'saturés > lipides': "Plus d'acides gras saturés que de lipides.",
  'kJ et kcal incompatibles': 'Les kilojoules et les calories ne concordent pas.',
};
const isGap = (note: string) => note.endsWith(' calculées');

/**
 * Un produit garde le motif écrit à sa lecture : lui seul tient compte de l'alcool, des kJ et des polyols de l'emballage.
 * Corrigé, il se juge sur ses valeurs, sans l'écart d'énergie que l'emballage expliquait.
 */
function notesOf({ source, quality_note, corrections }: Pick<Food, 'source' | 'quality_note' | 'corrections'>, values: Values): string[] {
  const read = quality_note?.split(', ') ?? [];
  if (source === 'off' && !corrections) return read;
  const notes = check(values);
  return source === 'off' && !read.some(isGap) ? notes.filter((note) => !isGap(note)) : notes;
}

/** Pourquoi le badge « valeurs douteuses » (P5), en clair, ou null. Ciqual a été contrôlée à l'import (A6). */
export function doubtOf({
  source, basis, quality_note, corrections, ...values
}: Values & Pick<Food, 'source' | 'basis' | 'quality_note' | 'corrections'>): Doubt | null {
  if (source === 'ciqual') return null;
  const { kcal } = values;
  const missing: string[] = [];
  const texts: string[] = [];
  for (const note of notesOf({ source, quality_note, corrections }, values)) {
    const name = CHECKED[note.split(' ')[0]!]!;
    const computed = note.match(/contre (\d+) calculées/)?.[1];
    if (note === 'kcal semble être en kJ') {
      const real = Math.round(kcal! / KJ_PER_KCAL);
      return { text: `${fmtKcal(kcal)}, ce sont sans doute des kilojoules : ${fmtKcal(real)} ?`, kcal: real };
    }
    if (computed) texts.push(`Les macros donnent ${fmtKcal(Number(computed))}, la fiche en annonce ${fmt(kcal!)}.`);
    else if (SAID[note]) texts.push(SAID[note]);
    else if (note === 'valeur estimée') texts.push('Valeur estimée par Open Food Facts.');
    else if (note.endsWith(' absent')) missing.push(name.toLowerCase());
    // Les bornes valent pour 100 g : à la pièce, elles ne disent rien.
    else if (basis === 'piece') continue;
    else if (note.startsWith('somme')) texts.push(`Plus de 100\u00a0g de nutriments pour ${PER[basis]}.`);
    else texts.push(`${name} : plus de ${name === 'Calories' ? fmtKcal(902) : fmtGrams(100)} pour ${PER[basis]}.`);
  }
  // Un champ laissé vide par l'utilisateur est inconnu, pas douteux (A12).
  if (missing.length && source !== 'personal') texts.unshift(`Il manque : ${missing.join(', ')}.`);
  return texts.length ? { text: texts.join(' ') } : null;
}

/** Une mesure à moitié remplie reste là, pour que foodProblem le dise. */
export function inputOf({ name, basis, values, unit, family = null }: FoodDraft): FoodInput {
  const label = unit.label.trim();
  const empty = !label && unit.amount === null;
  return { name: name.trim(), basis, ...values, unit: empty ? null : { label, amount: unit.amount ?? 0 }, family };
}
