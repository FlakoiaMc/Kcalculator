/**
 * Low FODMAP strict (R16) et version adaptée (R17). Une liste blanche : ce qui n'est pas connu comme pauvre est refusé,
 * et un nom qui dit ail, oignon, échalote ou poireau l'est aussi, où que la table des ingrédients l'ait rangé.
 */
import type { Dish, DishLine, FodmapRule, Ingredient, Swap } from './dish.ts';
import type { Family } from './family.ts';
import { lineAmounts } from './nutrition.ts';
import { fold } from './search.ts';
import type { Values } from './types.ts';

const STATUSES: readonly string[] = ['oui', 'plafond', 'etiquette', 'non'] satisfies FodmapRule['status'][];
const MAX_CHANGES = 3;
/** Ce qui part sans remplaçant, au plus, du poids cru : au-delà, ce n'est plus le même plat. */
const MOST_REMOVED = 0.25;

/** « sans ail ni oignon » n'en dit aucun ; Ciqual appelle la ciboulette « ciboule ou ciboulette ». */
const words = (list: string) => new RegExp(`(?<!\\b(?:sans|ni) )\\b(?:${list})\\b`);
const ALLIUMS: readonly (readonly [name: string, words: RegExp])[] = [
  ['ail', words('ails?|aulx|aill\\w+|aioli|persillade|garlic\\w*')],
  ['oignon', words('oi?gnons?|onions?|scallions?|cebettes?|ciboules?(?! ou ciboulette)')],
  ['échalote', words('echal\\w+|shallots?|challots?')],
  ['poireau', words('poireaux?|leeks?')],
];
const heard = new Map<string, readonly string[]>();
/** L'ail, l'oignon, l'échalote ou le poireau que dit un nom. Retenu : 790 recettes redisent les mêmes neuf cents noms (D16). */
function alliumsIn(name: string): readonly string[] {
  const known = heard.get(name);
  if (known) return known;
  const text = fold(name);
  const said = ALLIUMS.filter(([, words]) => words.test(text)).map(([allium]) => allium);
  heard.set(name, said);
  return said;
}

/** Un pain et une brioche tiennent par le gluten : leur farine ne se remplace pas. La levure chimique, elle, ne gêne pas. */
const YEAST = /\byeast\b|\blevain\b|\blevures?\b.*\bboulang/;

/** Les fiches qu'echanges.csv nomme sans leur code. Les autres, « celle du lait », sont celles de l'aliment remplacé. */
const CARDS: Readonly<Record<string, string>> = { 'celle du quinoa cuit': '9341', 'celle de la pleurote': '20114' };

/** Les lignes d'une liste, sans ses commentaires ni son en-tête. */
const rows = (csv: string): string[][] =>
  csv
    .split(/\r?\n/)
    .filter((row) => row.trim() && !row.startsWith('#'))
    .slice(1)
    .map((row) => row.split(';').map((cell) => cell.trim()));

/** fodmap.csv. Une ligne illisible arrête tout : la sauter changerait la liste sans le dire. */
export function readFodmap(csv: string): FodmapRule[] {
  return rows(csv).map(([name = '', status = '', grams = '']) => {
    const cap = grams ? Number(grams) : null;
    if (!name || !STATUSES.includes(status) || (status === 'plafond' ? !(cap! > 0) : cap !== null)) {
      throw new Error(`fodmap.csv, ligne illisible : ${name};${status};${grams}`);
    }
    return { name, status: status as FodmapRule['status'], cap };
  });
}

/** echanges.csv. */
export function readSwaps(csv: string): Swap[] {
  return rows(csv).map(([from = '', to = '', card = '', condition = '']) => {
    const [, by = to, grams] = to.match(/^(.+), (\d+) g par part$/) ?? [];
    return {
      from: from.split(',').map((name) => name.trim()),
      by: by === 'rien' ? null : by,
      code: /^\d+$/.test(card) ? card : (CARDS[card] ?? null),
      grams: grams ? Number(grams) : null,
      condition: condition || null,
    };
  });
}

/** Ce que l'utilisateur a changé à la liste, par nom : false, écarté ; true, réadmis. Un plafond et une étiquette à lire restent. */
export type FodmapChoices = Readonly<Record<string, boolean>>;

/** Cet aliment passe-t-il, après ce que l'utilisateur a changé à la liste ? */
export const admits = ({ name, status }: FodmapRule, choices: FodmapChoices): boolean => choices[name] ?? status !== 'non';

/** Écarte ou réadmet un aliment. Revenu à ce que dit la liste, il n'y laisse rien : une liste relue vaudra pour lui. */
export function choose(choices: FodmapChoices, rule: FodmapRule, on: boolean): FodmapChoices {
  const { [rule.name]: _, ...others } = choices;
  return on === admits(rule, {}) ? others : { ...others, [rule.name]: on };
}

const ADMITTED = ['listed', 'capped', 'label'] as const;
/** Admise : connue comme pauvre, sous son plafond, emballage à lire. Refusée : écartée, au-dessus, absente de la liste, poids inconnu. */
export type FodmapReason = (typeof ADMITTED)[number] | 'excluded' | 'over' | 'unlisted' | 'weightless';

export interface FodmapLine {
  line: DishLine;
  ok: boolean;
  reason: FodmapReason;
  /** Son plafond, en grammes servis pour une part. null : pas de plafond. */
  cap: number | null;
  /** Ce que la part contient de cet aliment, tous endroits réunis : c'est lui qui se compare au plafond. */
  served: number | null;
}

export interface FodmapCheck {
  ok: boolean;
  lines: FodmapLine[];
  /** « 7 sur 7 » : les lignes admises, sur `lines.length`. */
  admitted: number;
  /** « Vérifie : moutarde sans ail ni oignon » : ces aliments, tels que la liste les nomme. */
  labels: string[];
}

const namesOf = ({ name, ingredient }: DishLine): string[] => [name, ...(ingredient ? [ingredient.key, ingredient.name, ingredient.base] : [])];

/** Le contrôle d'une part, ligne par ligne (R16). */
export function checkFodmap(dish: Dish, rules: readonly FodmapRule[], choices: FodmapChoices = {}): FodmapCheck {
  /** Tout ce que la part contient de cet aliment : deux fois 40 g de tomate dépassent 60. */
  const served = (name: string) =>
    dish.lines.reduce((sum, { ingredient, grams }) => sum + (ingredient?.fodmap === name ? (grams ?? 0) : 0), 0);
  /** Un des noms de la ligne dit-il un ail que sa règle ne juge pas ? « Huile infusée à l'ail filtrée », que la liste admet tel quel, n'en cache pas. */
  const hides = (line: DishLine, rule: FodmapRule) => {
    const judged = rule.status === 'non' ? alliumsIn(rule.name) : [];
    const listed = (one: string) => rules.some(({ name, status }) => status !== 'non' && alliumsIn(name).length > 0 && fold(name) === fold(one));
    return namesOf(line).some((one) => alliumsIn(one).some((allium) => !choices[allium] && !judged.includes(allium)) && !listed(one));
  };
  const reasonOf = (line: DishLine, rule: FodmapRule | undefined): FodmapReason => {
    if (!rule) return 'unlisted';
    if (!admits(rule, choices) || hides(line, rule)) return 'excluded';
    if (line.grams === null) return 'weightless';
    if (rule.cap !== null) return served(rule.name) > rule.cap + 1e-9 ? 'over' : 'capped';
    return rule.status === 'etiquette' ? 'label' : 'listed';
  };
  const lines = dish.lines.map((line): FodmapLine => {
    const rule = rules.find(({ name }) => name === line.ingredient?.fodmap);
    const reason = reasonOf(line, rule);
    const whole = rule ? served(rule.name) : line.grams;
    return { line, ok: (ADMITTED as readonly string[]).includes(reason), reason, cap: rule?.cap ?? null, served: whole };
  });
  const admitted = lines.filter(({ ok }) => ok).length;
  const labels = lines.filter(({ reason }) => reason === 'label').map(({ line }) => line.ingredient!.fodmap!);
  return { ok: admitted > 0 && admitted === lines.length, lines, admitted, labels: [...new Set(labels)] };
}

/** Une fiche Ciqual, pour 100 g. */
export interface SwapFood extends Values {
  name: string;
  family: Family | null;
}

/** Un changement de la version low FODMAP. `to` null : retiré, rien à la place. Poids du remplaçant pour une part, cru puis servi. */
export interface FodmapChange {
  from: string;
  to: string | null;
  raw: number | null;
  grams: number | null;
}

export interface FodmapVersion {
  dish: Dish;
  changes: FodmapChange[];
  /** Pour chaque ligne de `dish`, celle d'avant, par son rang. `same` : la fiche est restée la sienne ; sinon, celle du remplaçant. */
  origins: { index: number; same: boolean }[];
  /** Son contrôle. À montrer tel quel : la liste ne connaît pas « bouillon sans ail ni oignon », les échanges si. */
  check: FodmapCheck;
}

/** Deux poids du même aliment. Rien avant : le second. Un poids inconnu le reste (règle 3). */
const plus = (before: number | null | undefined, more: number | null = null): number | null =>
  before === undefined ? more : before === null || more === null ? null : before + more;
const UNKNOWN: Values = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };

function replace(line: DishLine, by: string, { code, grams }: Swap, foods: ReadonlyMap<string, SwapFood>): DishLine {
  const name = by[0]!.toUpperCase() + by.slice(1);
  const weights = { raw: grams ?? line.raw, grams: grams ?? line.grams };
  const same: Ingredient = { ...line.ingredient!, name, base: by, cupboard: false, fodmap: by };
  // Même fiche : c'est le même aliment, sans son lactose ou son gluten. Il garde son image et ses valeurs.
  if (code === null) return { ...line, ...weights, name, ingredient: same };
  const card = foods.get(code);
  return {
    ...{ name, ...weights, family: card?.family ?? null },
    ingredient: { ...same, key: by, raw: code, served: code, ml: null, piece: null, measures: {} },
    amounts: lineAmounts({ ...(card ?? UNKNOWN), basis: 'g', quantity: weights.grams ?? 0, unit_label: 'g', unit_amount: 1 }),
  };
}

/** La seule condition d'echanges.csv. Une autre, que l'appli ne sait pas vérifier, bloque l'échange. */
const allows = (condition: string | null, { kind, lines }: Dish): boolean =>
  condition === null ||
  (condition.startsWith('sans levure de boulanger') &&
    kind !== 'pain' &&
    !lines.some((line) => namesOf(line).some((name) => YEAST.test(fold(name)))));

/** La version low FODMAP d'une recette refusée (R17). null : rien à changer, un refus reste, ou plus de trois changements. */
export function adapt(
  dish: Dish,
  rules: readonly FodmapRule[],
  swaps: readonly Swap[],
  foods: ReadonlyMap<string, SwapFood>,
  choices: FodmapChoices = {},
): FodmapVersion | null {
  const before = checkFodmap(dish, rules, choices);
  if (before.ok) return null;
  // Par aliment, tel que la liste le nomme : à deux endroits, il ne fait qu'un changement.
  const changes = new Map<string, FodmapChange>();
  const lines: DishLine[] = [];
  const origins: FodmapVersion['origins'] = [];
  let removed = 0;
  for (const [index, { line, ok }] of before.lines.entries()) {
    if (ok) {
      lines.push(line);
      origins.push({ index, same: true });
      continue;
    }
    const old = line.ingredient?.fodmap;
    const swap = swaps.find(({ from }) => old && from.includes(old));
    if (!old || !swap || !allows(swap.condition, dish)) return null;
    const known = changes.get(old);
    // « 10 g par part », que l'oignon nouveau soit à un endroit ou à deux.
    if (known && swap.grams !== null) continue;
    const next = swap.by === null ? null : replace(line, swap.by, swap, foods);
    if (next) {
      lines.push(next);
      origins.push({ index, same: swap.code === null });
    } else removed += line.raw ?? 0;
    changes.set(old, {
      ...{ from: known?.from ?? line.name, to: next?.name ?? null },
      raw: plus(known?.raw, next?.raw),
      grams: plus(known?.grams, next?.grams),
    });
  }
  const whole = dish.lines.reduce((sum, { raw }) => sum + (raw ?? 0), 0);
  if (changes.size > MAX_CHANGES || removed > MOST_REMOVED * whole) return null;
  // Un remplaçant que la liste ne connaît pas est admis par echanges.csv ; écarté par l'utilisateur, il ne l'est pas.
  const added = swaps.flatMap(({ by }) => (by && !rules.some(({ name }) => name === by) ? [{ name: by, status: 'oui' as const, cap: null }] : []));
  // Rien d'autre de la recette ne suit : ses totaux et son poids sont ceux d'avant.
  const adapted: Dish = { title: dish.title, minutes: dish.minutes, kind: dish.kind, lines };
  const check = checkFodmap(adapted, [...rules, ...added], choices);
  return check.ok ? { dish: adapted, changes: [...changes.values()], origins, check } : null;
}
