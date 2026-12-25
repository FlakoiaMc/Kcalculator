/**
 * Décomposer un plat emballé : retrouver le poids de ses ingrédients à partir de l'étiquette (P13).
 * Portage de doc/specs/v2/reference/decomposer.mjs : mêmes réglages, mêmes résultats.
 *
 * Open Food Facts donne la liste des ingrédients, du plus lourd au plus léger, quelques pourcentages écrits sur l'emballage,
 * une première estimation de chaque poids, et le code Ciqual de chacun quand il le connaît.
 * Le calage part de cette estimation et cherche les poids qui redonnent l'étiquette sans casser l'ordre ni les pourcentages écrits.
 */
import { parseDecimal } from './numbers.ts';
import type { Nutrient, Values } from './types.ts';

/** Les pourcentages sont ceux du plat entier, même dans `parts`. */
export interface PackIngredient {
  name: string;
  /** Code Ciqual ; null : Open Food Facts ne le connaît pas. */
  code: string | null;
  estimate: number;
  /** Écrit sur l'emballage ; null : il ne le dit pas. */
  written: number | null;
  /** « tomates : tomates, jus de tomates ». */
  parts: readonly PackIngredient[];
}

/** Un aliment Ciqual et sa part du plat, de 0 à 1. */
export interface Share {
  code: string;
  share: number;
}

/** Ce que le calage compare à l'étiquette, et son poids : les calories comptent en vingtièmes, comme des grammes. */
const WEIGHTS: readonly (readonly [Nutrient, number])[] = [
  ...[['kcal', 1 / 20], ['protein', 1], ['carbs', 1], ['fat', 1.5], ['salt', 2], ['sugars', 0.5], ['fiber', 0.5]] as const,
];
const HARD = 400; // tenir les pourcentages écrits et l'ordre de la liste
const SOFT = 0.6; // sinon, rester près de l'estimation d'Open Food Facts
const COVERAGE = 0.9; // part du poids dont l'aliment est connu
const KCAL_GAP = 0.1; // sur l'étiquette
const MACRO_GAP = 2.5; // g pour 100 g

/** Un ingrédient composé vaut ses parties, si toutes sont connues et que lui ne l'est pas. */
const leaves = (list: readonly PackIngredient[], isKnown: (item: PackIngredient) => boolean): PackIngredient[] =>
  list.flatMap((item) => {
    const parts = leaves(item.parts, isKnown);
    return parts.length && !isKnown(item) && parts.every(isKnown) ? parts : [item];
  });

/**
 * Le point le plus proche dont les parts sont positives et font 1 : le même retrait partout, zéro là où il dépasse.
 * Sans trier, contrairement à la référence : le calage entier va deux fois plus vite.
 */
function toShares(values: readonly number[]): number[] {
  let cut = -Infinity;
  for (let left = 0; ; ) {
    let sum = 0;
    let count = 0;
    for (const x of values)
      if (x > cut) {
        sum += x;
        count++;
      }
    if (count === left) return values.map((x) => Math.max(x - cut, 0));
    left = count;
    cut = (sum - 1) / count;
  }
}

function dot(a: readonly number[], b: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

/**
 * `label` : l'étiquette pour 100 g ; `card` : la fiche Ciqual d'un code. Les parts, de la plus lourde à la plus légère.
 * null : pas assez d'ingrédients connus, ou l'étiquette ne se retrouve pas. Le plat se note alors tel quel.
 */
export function decompose(
  ingredients: readonly PackIngredient[],
  label: Values,
  card: (code: string) => Values | undefined,
): Share[] | null {
  const { kcal } = label;
  if (kcal == null) return null;
  const cardOf = ({ code }: PackIngredient) => (code == null ? undefined : card(code));
  const all = leaves(ingredients, (item) => cardOf(item)?.kcal != null);
  const known = all.flatMap((item) => {
    const values = cardOf(item);
    return values?.kcal != null ? [{ ...item, code: item.code!, values }] : [];
  });
  const total = (list: readonly PackIngredient[]) => list.reduce((sum, { estimate }) => sum + estimate, 0);
  if (known.length < 2 || total(known) < COVERAGE * total(all)) return null;

  const compared = WEIGHTS.filter(([nutrient]) => label[nutrient] != null);
  const rows = compared.map(([nutrient, weight]) => known.map(({ values }) => weight * (values[nutrient] ?? 0)));
  const columns = known.map((_, i) => rows.map((row) => row[i]!));
  const wanted = compared.map(([nutrient, weight]) => weight * label[nutrient]!);
  const start = toShares(known.map(({ estimate }) => Math.max(estimate, 0.01) / Math.max(total(known), 1)));
  const step = 1 / (rows.flat().reduce((sum, a) => sum + a * a, 0) + 5 * HARD + 1);
  let x = start;
  let y = start;
  let t = 1;
  // Descente de gradient accélérée, ramenée à des parts à chaque pas.
  for (let turn = 0; turn < 3000; turn++) {
    const gaps = rows.map((row, m) => dot(row, y) - wanted[m]!);
    const slope = y.map((q, i) => {
      const { written } = known[i]!;
      return dot(columns[i]!, gaps) + SOFT * (q - start[i]!) + (written != null ? HARD * (q - written / 100) : 0);
    });
    for (let i = 0; i + 1 < y.length; i++) {
      const excess = Math.max(y[i + 1]! - y[i]!, 0);
      slope[i]! -= HARD * excess;
      slope[i + 1]! += HARD * excess;
    }
    const next = toShares(y.map((q, i) => q - step * slope[i]!));
    const u = (1 + Math.sqrt(1 + 4 * t * t)) / 2;
    y = next.map((q, i) => q + ((t - 1) / u) * (q - x[i]!));
    x = next;
    t = u;
  }

  // Un même aliment ne fait qu'une ligne ; sous 1 %, il disparaît, sauf le sel. Puis les parts refont 1.
  const merged = new Map<string, { values: Values; share: number }>();
  known.forEach(({ code, values }, i) => merged.set(code, { values, share: (merged.get(code)?.share ?? 0) + x[i]! }));
  const kept = [...merged].filter(([, { values, share }]) => share >= 0.01 || (share >= 0.001 && (values.salt ?? 0) > 50));
  const sum = kept.reduce((sum, [, { share }]) => sum + share, 0);
  const shares = kept.map(([code, { values, share }]) => ({ code, values, share: share / sum })).sort((a, b) => b.share - a.share);
  const gives = (nutrient: Nutrient) => shares.reduce((sum, { values, share }) => sum + share * (values[nutrient] ?? 0), 0);
  const fits =
    Math.abs(gives('kcal') - kcal) <= KCAL_GAP * kcal &&
    (['protein', 'carbs', 'fat'] as const).every((macro) => label[macro] == null || Math.abs(gives(macro) - label[macro]) <= MACRO_GAP);
  return fits ? shares.map(({ code, share }) => ({ code, share })) : null;
}

/** Texte ou nombre, de 0 à 100. */
function percentOf(raw: unknown): number | null {
  const x = typeof raw === 'string' ? parseDecimal(raw) : raw;
  return typeof x === 'number' && x >= 0 && x <= 100 ? x : null;
}
const codeOf = (raw: unknown): string | null => (/^\d+$/.test(String(raw)) ? String(raw) : null);
const isRecord = (raw: unknown): raw is Record<string, unknown> => typeof raw === 'object' && raw !== null && !Array.isArray(raw);

/** Le champ `ingredients` d'Open Food Facts. Un champ abîmé vaut un champ absent : il ne fait pas perdre les autres. */
export function readIngredients(raw: unknown): PackIngredient[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).map((item) => ({
    name: typeof item.text === 'string' ? item.text : '',
    code: codeOf(item.ciqual_food_code) ?? codeOf(item.ciqual_proxy_food_code),
    estimate: percentOf(item.percent_estimate) ?? 0,
    written: percentOf(item.percent),
    parts: readIngredients(item.ingredients),
  }));
}
