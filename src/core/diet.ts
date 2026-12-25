/**
 * L'analyse de l'assiette (S18 à S22), par familles d'aliments, sur les jours complets d'une période. Elle décrit, elle ne note pas.
 * Un repère se juge sur le nombre affiché : « 3 par jour, repère 3 » ne peut pas être manqué.
 */
import type { Family } from './family.ts';
import { fmt, plural } from './format.ts';
import { round, roundTo } from './numbers.ts';
import type { Span } from './progress.ts';
import type { Section } from './types.ts';

/** Une ligne telle qu'elle a été mangée, ma part comprise. */
export interface Eaten {
  day: string;
  section: Section;
  /** null : famille inconnue. */
  family: Family | null;
  /** null : compté à la pièce, sans poids. */
  grams: number | null;
  kcal: number | null;
  protein: number | null;
  fat: number | null;
}

export interface Period {
  span: Span;
  /** Les jours complets, au sens de counts() (S3). Ce qui a été mangé un autre jour est ignoré. */
  days: readonly string[];
  eaten: readonly Eaten[];
}

type Amount = 'grams' | 'kcal' | 'protein' | 'fat';

function counted({ days, eaten }: Period): Eaten[] {
  const kept = new Set(days);
  return eaten.filter(({ day }) => kept.has(day));
}

const add = (lines: readonly Eaten[], amount: Amount): number => lines.reduce((sum, line) => sum + (line[amount] ?? 0), 0);

const of = (lines: readonly Eaten[], ...families: readonly Family[]): Eaten[] =>
  lines.filter(({ family }) => family !== null && families.includes(family));

/** Jours complets demandés (S18). */
const NEEDED: Record<Span, number> = { 7: 4, 30: 15, 90: 45 };

/** `count` : les jours qui manquent, ou la part en % des calories dont la famille reste inconnue. */
export type Enough = { ok: true } | { ok: false; lacks: 'days' | 'detail'; count: number; text: string };

export function enough(period: Period): Enough {
  const lines = counted(period);
  const kcal = add(lines, 'kcal');
  // Des jours sans une calorie n'apprennent rien.
  const count = NEEDED[period.span] - (kcal ? period.days.length : 0);
  if (count > 0) {
    const text = `Encore ${count} ${plural(count, 'jour')} ${plural(count, 'complet')} pour voir ton style.`;
    return { ok: false, lacks: 'days', count, text };
  }
  const vague = lines.filter(({ family }) => family === null || family === 'dish');
  const share = roundTo((100 * add(vague, 'kcal')) / kcal, 1);
  if (share <= 40) return { ok: true };
  return { ok: false, lacks: 'detail', count: round(share), text: `${fmt(share)}\u00a0% de tes calories viennent de plats pas détaillés.` };
}

/** Les six origines de S19. Gâteaux, sauces, matières grasses et boissons n'en ont pas : leur famille ne dit pas d'où viennent leurs protéines. */
const SOURCES = {
  plant: ['vegetable', 'fruit', 'juice', 'legume', 'nut', 'whole_grain', 'refined_grain', 'potato', 'plant_protein'],
  fish: ['fish'],
  poultry: ['poultry'],
  dairy: ['dairy', 'cheese'],
  egg: ['egg'],
  red_meat: ['red_meat', 'cold_cuts'],
} as const satisfies Record<string, readonly Family[]>;
export type Origin = keyof typeof SOURCES;
export const ORIGINS = Object.keys(SOURCES) as Origin[];

/** Des parts entières qui font 100 : ce que la troncature perd va aux plus forts restes. null : aucune protéine à partager. */
export function proteinOrigins(period: Period): Record<Origin, number> | null {
  const lines = counted(period);
  const grams = ORIGINS.map((origin) => add(of(lines, ...SOURCES[origin]), 'protein'));
  const all = grams.reduce((sum, x) => sum + x, 0);
  if (!all) return null;
  const parts = ORIGINS.map((origin, i) => ({ origin, exact: (100 * grams[i]!) / all })).sort((a, b) => (b.exact % 1) - (a.exact % 1));
  const lost = 100 - parts.reduce((sum, { exact }) => sum + Math.floor(exact), 0);
  return Object.fromEntries(parts.map(({ origin, exact }, i) => [origin, Math.floor(exact) + (i < lost ? 1 : 0)])) as Record<Origin, number>;
}

/** Les sections où ces lignes, ensemble, pèsent `least` grammes au moins. */
function times(lines: readonly Eaten[], least: number): number {
  const weights = new Map<string, number>();
  for (const { day, section, grams } of lines) weights.set(day + section, (weights.get(day + section) ?? 0) + (grams ?? 0));
  return [...weights.values()].filter((grams) => round(grams) >= least).length;
}

const DRINKS: readonly (Family | null)[] = ['juice', 'soft_drink', 'alcohol', 'drink', null]; // sans famille, ce pourrait en être une

/** Calories par gramme, boissons exclues ; null : rien n'a de poids. */
function density(lines: readonly Eaten[]): number | null {
  const weighed = lines.filter(({ family, grams }) => grams && !DRINKS.includes(family));
  return weighed.length ? add(weighed, 'kcal') / add(weighed, 'grams') : null;
}

/** Des fois ou des grammes de la période, ramenés à sept jours (S18). Une semaine entière se dit telle quelle. */
const weekly = (x: number, { days }: Period): number => (7 * x) / days.length;
const perWeek = ({ days }: Period): string => (days.length === 7 ? '' : ' par semaine');

/** Le poids d'une fois, poisson ou viande (S20, S22). */
const HELPING = 50;

export interface Cursor {
  left: string;
  right: string;
  /** De 0, à gauche, à 1, à droite. null : rien ne permet de le placer. */
  at: number | null;
  /** Sur la période d'avant ; null aussi quand elle ne suffit pas (S18). */
  before: number | null;
  text: string;
}

function measure(period: Period) {
  const lines = counted(period);
  const fish = weekly(times(of(lines, 'fish'), HELPING), period);
  const meat = weekly(times(of(lines, 'red_meat', 'poultry', 'cold_cuts'), HELPING), period);
  const plant = proteinOrigins(period)?.plant ?? null;
  const rich = density(lines);
  return {
    ...{ fish, meat, plant, rich },
    at: [
      fish + meat ? meat / (fish + meat) : 0.5,
      plant === null ? null : (100 - plant) / 100,
      rich === null ? null : Math.min(Math.max((rich - 0.8) / 1.2, 0), 1),
    ] as const,
  };
}

/** Poisson ou viande, végétal ou animal, léger ou riche (S20). Ni poisson ni viande : au milieu, et la phrase le dit. */
export function cursors(now: Period, before: Period): [Cursor, Cursor, Cursor] {
  const { fish, meat, plant, rich, at } = measure(now);
  const past = enough(before).ok ? measure(before) : null;
  const more = plant === null || past === null || past.plant === null ? 0 : plant - past.plant;
  const change = more ? `, ${Math.abs(more)} de ${more > 0 ? 'plus' : 'moins'}` : '';
  const known = (x: number | null, decimals = 0) => (x === null ? '?' : fmt(x, decimals));
  const kcal = add(counted(now), 'kcal') / now.days.length;
  const cursor = (i: 0 | 1 | 2, left: string, right: string, text: string): Cursor => ({ left, right, at: at[i], before: past?.at[i] ?? null, text });
  return [
    cursor(0, 'Poisson', 'Viande', fish + meat ? `Poisson ${fmt(fish, 1)} fois, viande ${fmt(meat, 1)} fois${perWeek(now)}` : 'Ni poisson, ni viande'),
    cursor(1, 'Végétal', 'Animal', `${known(plant)}\u00a0% de protéines végétales${change}`),
    cursor(2, 'Léger', 'Riche', `${known(rich, 1)} kcal par gramme, ${fmt(kcal)} par jour`),
  ];
}

export type MarkerKey = Extract<
  Family,
  'vegetable' | 'fruit' | 'legume' | 'whole_grain' | 'nut' | 'fish' | 'olive_oil' | 'red_meat' | 'cold_cuts'
>;

export interface Marker {
  key: MarkerKey;
  label: string;
  /** Telle qu'elle s'affiche, ramenée au jour ou à sept jours. null : pas de matière grasse ajoutée, donc pas de part. */
  value: number | null;
  goal: number;
  /** Un repère à ne pas dépasser. */
  most: boolean;
  /** null : ne se juge pas, sans matière grasse ajoutée ou faute d'un poids. */
  reached: boolean | null;
  /** « 3,2 par jour » ; « 1,6 par jour, repère 2 » */
  text: string;
}

const PORTION = 80;

interface Row extends Pick<Marker, 'key' | 'label' | 'goal'> {
  /** Avant arrondi. */
  exact: number | null;
  /** Ce qui suit le nombre. */
  words: string;
  /** « g » ou « % », écrite aussi après le repère. Sans elle, la valeur a une décimale. */
  unit?: string;
  most?: true;
  /** Les familles à peser. Une seule ligne sans poids, et la valeur n'est qu'un « au moins » (règle 3). */
  weighed?: readonly Family[];
}

/** Les neuf repères, dans l'ordre du tableau de S22. */
export function markers(period: Period): Marker[] {
  const lines = counted(period);
  const { length } = period.days;
  const week = perWeek(period);
  const grams = (family: Family) => add(of(lines, family), 'grams');
  // Un jus par jour au plus : le plafond vaut pour chaque jour, pas pour leur moyenne.
  const juices = period.days.map((day) => Math.min(add(of(lines, 'juice').filter((line) => line.day === day), 'grams'), PORTION));
  const fruits = grams('fruit') + juices.reduce((sum, x) => sum + x, 0);
  const handfuls = weekly(grams('nut') / 30, period);
  const [olive, other] = [add(of(lines, 'olive_oil'), 'fat'), add(of(lines, 'other_fat'), 'fat')];
  const rows: Row[] = [
    { key: 'vegetable', label: 'Légumes', goal: 3, exact: grams('vegetable') / PORTION / length, words: ' par jour' },
    { key: 'fruit', label: 'Fruits', goal: 2, exact: fruits / PORTION / length, words: ' par jour', weighed: ['fruit', 'juice'] },
    { key: 'legume', label: 'Légumes secs', goal: 2, exact: weekly(times(of(lines, 'legume'), 75), period), words: week || ' fois' },
    { key: 'whole_grain', label: 'Céréales complètes', goal: 1, exact: add(of(lines, 'whole_grain'), 'kcal') / 120 / length, words: ' par jour', weighed: [] },
    { key: 'nut', label: 'Fruits à coque', goal: 3, exact: handfuls, words: ` ${plural(roundTo(handfuls, 1), 'poignée')}${week}` },
    { key: 'fish', label: 'Poisson', goal: 2, exact: weekly(times(of(lines, 'fish'), HELPING), period), words: week || ' fois' },
    {
      ...{ key: 'olive_oil', label: "Huile d'olive", goal: 50, exact: olive + other ? (100 * olive) / (olive + other) : null },
      ...{ unit: '\u00a0%', words: ' des graisses', weighed: [] },
    },
    { key: 'red_meat', label: 'Viande rouge', goal: 500, exact: weekly(grams('red_meat'), period), unit: '\u00a0g', words: week, most: true },
    { key: 'cold_cuts', label: 'Charcuterie', goal: 150, exact: weekly(grams('cold_cuts'), period), unit: '\u00a0g', words: week, most: true },
  ];
  return rows.map(({ key, label, goal, exact, words, unit = '', most = false, weighed = [key] }) => {
    if (exact === null) return { key, label, value: null, goal, most, reached: null, text: 'pas de graisse ajoutée' };
    const value = roundTo(exact, unit ? 0 : 1);
    const met = most ? value <= goal : value >= goal;
    const unsure = of(lines, ...weighed).some((line) => line.grams === null);
    // Le poids qui manque ne peut que s'ajouter : il ne change ni un minimum atteint, ni un maximum dépassé.
    const reached = unsure && met === most ? null : met;
    const amount = !unsure ? fmt(value, 1) : value ? `au moins ${fmt(value, 1)}` : '?';
    return { key, label, value, goal, most, reached, text: `${amount}${unit}${words}${reached ? '' : `, repère ${goal}${unit}`}` };
  });
}

/** Ce que lit le titre : les repères atteints, les parts de S19 en %, les calories par gramme. Viande : rouge, volaille et charcuterie. */
export interface Facts {
  reached: number;
  fish: number;
  meat: number;
  density: number | null;
}

/** Part des protéines, en %, qui vient de la viande et du poisson : rien, à l'arrondi près. */
const meatless = (share: number): boolean => share <= 1;

export function isVegetarian(period: Period): boolean {
  const parts = proteinOrigins(period);
  return parts !== null && meatless(parts.fish + parts.poultry + parts.red_meat);
}

/** Le titre de S21, en une ou deux parties : dans chacune, la première ligne vraie. */
export function styleOf({ reached, fish, meat, density }: Facts): string[] {
  const mediterranean = reached >= 6;
  const vegetarian = meatless(fish + meat);
  const pescetarian = meat <= 1 && fish > 1;
  const first = [
    mediterranean && 'Méditerranéen',
    vegetarian && 'Végétarien',
    pescetarian && 'Pescétarien',
    meat <= 15 && 'Flexitarien',
    meat >= 30 && 'Carné',
    'Varié',
  ].find(Boolean) as string;
  const second = [
    mediterranean && vegetarian && 'végétarien',
    mediterranean && pescetarian && 'pescétarien',
    // Zéro poisson vaut zéro viande, mais n'est pas un côté.
    !vegetarian && (mediterranean || !pescetarian) && fish >= meat && 'côté poisson',
    density !== null && density <= 1.25 && 'léger',
    density !== null && density > 1.45 && 'riche',
  ].find(Boolean);
  return second ? [first, second] : [first];
}

export function style(period: Period): string[] {
  const parts = proteinOrigins(period);
  const rich = density(counted(period));
  return styleOf({
    reached: markers(period).filter(({ reached }) => reached).length,
    // Inconnues : aucune comparaison n'est vraie, il reste « Varié ».
    fish: parts ? parts.fish : NaN,
    meat: parts ? parts.poultry + parts.red_meat : NaN,
    density: rich === null ? null : roundTo(rich, 2),
  });
}
