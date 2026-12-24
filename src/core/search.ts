/**
 * La recherche d'aliments, pour la frappe et pour l'IA (A8). Portage de doc/specs/reference/base/recherche.mjs.
 * Le tri est une clé lexicographique : aucun poids à régler, un classement s'explique toujours.
 * Un résultat surprenant se corrige dans les listes de mots, jamais dans l'ordre de la clé.
 */
import type { Searchable } from './types.ts';

const list = (text: string) => new Set(text.trim().split(/\s+/));

const STOP = list('de du des d la le les l au aux a en et ou un une par ex etc');
/** Mots qui décrivent un état ou une précision, pas un autre aliment. */
const NEUTRAL = list(`cru crue crus crues cuit cuite cuits cuites bouilli bouillie bouillis bouillies vapeur four
  roti rotie rotis roties grille grillee grilles grillees poele poelee poeles poelees
  nature standard courant courante moyen moyenne aliment sans avec non ajoute ajoutes precision
  chair pulpe peau viande pepin pepins noyau demi ecreme egoutte egouttee environ
  mg minimum maximum matiere matieres grasse grasses`);
/** Neutres avant la première virgule seulement : « Riz blanc », mais pas « Oeuf, blanc ». */
const NEUTRAL_HEAD = new Set([...NEUTRAL, ...list('blanc blanche seches fraiches alimentaire')]);
/** Neutres après seulement : « cuit à l'eau », « sans sel ajouté », mais pas « Eau minérale » ni « Sel au céleri ». */
const NEUTRAL_TAIL = new Set([...NEUTRAL, ...list('eau sel sucres superieur')]);
const RAW = list('cru crue crus crues');
const COOKED = list('cuit cuite cuits cuites');
const COOKING = new Set([
  ...COOKED,
  ...list(`bouilli bouillie bouillis bouillies vapeur roti rotie rotis roties grille grillee grilles grillees
    poele poelee poeles poelees frit frite frits frites dur poche brouille braise braisee`),
]);
/** Ces mots-là ne disent pas une cuisson faite : « pâte pressée non cuite », « préfrite, à cuire », « bonbon dur ». */
const NOT_COOKED = /\b(non cuite?s?|a cuire|pour cuisson|bonbon dur)\b/;
/** À part : 100 g de café moulu ne sont pas 100 g de café. Ces libellés reculent si la requête ne les nomme pas. */
const APART = list(`poudre deshydrate deshydratee deshydrates deshydratees lyophilise lyophilisee moulu moulue soluble
  feuille puree cheval martinique shiitake`);
/** Ce qui désigne la version courante d'un aliment. */
const COMMON = /aliment moyen|sans precision|tout type,|, nature$|chair et peau, crue?$/;
/** 0 : aliment simple ; puis produits sucrés, glaces et aides culinaires, puis plats, puis aliments pour bébé. */
const FAMILY = new Map([['07', 1], ['08', 1], ['10', 1], ['01', 2], ['11', 3]]);
/** L'état proposé d'abord. Exceptions par sous-groupe : tubercules et légumes secs cuits, œufs crus. */
const STATE_OF_GROUP = new Map([['02', 'cru'], ['03', 'cuit'], ['04', 'cuit']]);
const STATE_OF_SUBGROUP = new Map([['tubercules', 'cuit'], ['legumineuses', 'cuit'], ['oeufs', 'cru']]);
/**
 * Mots du quotidien, seuls ou par deux, que la table dit autrement. Clés sans accents, sans « de », sans s ni x final.
 * « patate douce » échappe ainsi à « patate », et « noisettes » cherche au singulier, comme l'écrit la table.
 */
const ALIASES = new Map(Object.entries({
  patate: 'pomme terre', pdt: 'pomme terre', 'patate douce': 'patate douce', spaghetti: 'pâtes', coquillette: 'pâtes',
  penne: 'pâtes', tagliatelle: 'pâtes', macaroni: 'pâtes', fusilli: 'pâtes', farfalle: 'pâtes', yoghourt: 'yaourt',
  yogourt: 'yaourt', margarine: 'matière grasse tartinable doux', 'creme fraiche': 'crème', 'creme entiere': 'crème 30',
  'creme liquide': 'crème fluide', 'fromage rape': 'emmental râpé', 'gruyere rape': 'emmental râpé', 'lait soja': 'boisson soja',
  'lait amande': 'boisson amande', 'lait avoine': 'boisson avoine', 'lait riz': 'boisson riz',
  'lait chocolate': 'boisson lactée chocolat', 'ice tea': 'boisson thé', 'the glace': 'boisson thé', soda: 'boisson gazeuse',
  coca: 'cola', pepsi: 'cola', zero: 'sans sucres ajoutés édulcorants', light: 'sans sucres ajoutés édulcorants',
  'jambon blanc': 'jambon cuit', 'poulet roti': 'poulet rôties', 'blanc poulet': 'poulet filet',
  'escalope poulet': 'poulet filet', 'viande hachee': 'steak haché', 'steak vegetal': 'haché végétal', potage: 'soupe',
  veloute: 'soupe', boite: 'appertisé', conserve: 'appertisé', noisette: 'noisette', cassonade: 'sucre roux',
  nutella: 'pâte tartiner chocolat noisette', 'barre cereale': 'barre céréalière', 'corn flake': 'pétales maïs',
  cornflake: 'pétales maïs', granola: 'muesli croustillant', 'glace vanille': 'glace bac', 'glace chocolat': 'glace bac',
  'biere blonde': 'bière coeur marché', 'eclair chocolat': 'éclair', 'eclair cafe': 'éclair',
}));
/** L'aliment à mettre en tête quand ces mots sont tapés seuls : « farine », mais pas « farine de riz ». */
const USUAL = new Map(Object.entries({
  farine: 'farine blé t55', ble: 'blé dur précuit cuit', baguette: 'pain baguette', 'pain cereale': 'pain céréales graines',
  biscotte: 'biscotte classique', biscuit: 'biscuit sec', granola: 'muesli croustillant uniquement non',
  'galette riz': 'galette riz complet', tortilla: 'tortilla souple', lasagne: 'lasagnes viande',
  'sauce tomate': 'sauce tomate oignons', huile: 'huile colza', puree: 'purée pomme terre', chip: 'chips pomme terre',
  carotte: 'carotte crue', poivron: 'poivron rouge cru', radi: 'radis rouge', 'poireau cuit': 'poireau bouilli',
  ciboulette: 'ciboulette fraîche', 'olive verte': 'olive verte saumure', cerise: 'ceriser', pruneau: 'pruneau sec',
  'fruit sec': 'fruits coques', 'salade fruit': 'salade fruits crue', 'jus orange': 'jus orange pur', coca: 'cola sucré',
  cola: 'cola sucré', biere: 'bière coeur marché', cappuccino: 'café lait cappuccino', 'lait ecreme': 'lait écrémé uht',
  'riz lait': 'riz lait nature', faisselle: 'faisselle 6', 'petit suisse': 'petit suisse nature 10',
  'fromage chevre': 'fromage chèvre bûche', omelette: 'omelette nature', saucisson: 'saucisson sec', merguez: 'merguez cuite',
  'brochette poulet': 'brochette volaille cuite', 'brochette volaille': 'brochette volaille cuite',
  'brochette boeuf': 'brochette boeuf cuite', surimi: 'surimi bâtonnets', 'boeuf bourguignon': 'boeuf bourguignon préemballé',
  tartiflette: 'tartiflette reblochon', gnocchi: 'gnocchi pomme terre cuit', nouille: 'nouilles asiatiques cuisinées',
  'galette roi': 'galette rois frangipane', 'vin blanc': 'vin blanc sec', 'cafe creme': 'café lait crème',
}));

type State = 'cru' | 'cuit' | null;
/** [palier, état, premier mot, à part, −couverture, finesse, famille, précis, précisions, état attendu, mots, libellé] */
type Key = readonly (number | string)[];

interface Word {
  text: string;
  folded: string;
  /** Sans accents ni marque du pluriel. */
  root: string;
  /** La racine avec ses accents, sans l'initiale : la table écrit « Epinard » ou « Épinard ». */
  accents: string;
  /** La racine sans h muet : « aricot » trouve « haricot ». */
  sound: string;
}

/** Un aliment dont le libellé est déjà découpé : une fois au chargement, plus rien à chaque frappe. */
export interface Prepared<T extends Searchable = Searchable> {
  item: T;
  words: readonly Word[];
  /** Mots utiles avant la première virgule, une liste par nom séparé par « ou ». */
  heads: readonly (readonly Word[])[];
  state: State;
  apart: boolean;
  /** Fin de la clé, la même pour toutes les requêtes. */
  rank: Key;
}

/** `close` : une partie des mots seulement. */
export interface Hit<T extends Searchable = Searchable> {
  item: T;
  key: Key;
  close: boolean;
}

const lower = (text: string) => text.toLowerCase().replaceAll('œ', 'oe').replaceAll('æ', 'ae').replaceAll('’', "'");
const unaccent = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');
const singular = (word: string) => (word.length >= 4 && /[sx]$/.test(word) ? word.slice(0, -1) : word);

/** Sans accents ni casse. */
export const fold = (text: string): string => unaccent(lower(text));

function split(label: string): Word[] {
  return (lower(label).normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? []).map((text) => {
    const folded = unaccent(text);
    const root = singular(folded);
    return { text, folded, root, accents: singular(text).slice(1), sound: root.replace(/^h/, '') };
  });
}

const some = (words: readonly Word[], set: ReadonlySet<string>) => words.some((word) => set.has(word.folded));
const useful = (words: readonly Word[], neutral: ReadonlySet<string>) =>
  words.filter(({ folded, text }) => !STOP.has(folded) && !neutral.has(folded) && !/^\d+$/.test(text));

const stateIn = (words: readonly Word[]): State => (some(words, RAW) ? 'cru' : some(words, COOKING) ? 'cuit' : null);
export const stateOf = (label: string): State => (NOT_COOKED.test(fold(label)) ? null : stateIn(split(label)));

export function prepare<T extends Searchable>(item: T): Prepared<T> {
  const words = split(item.label);
  const state = stateIn(words);
  const plain = fold(item.label);
  const [, head = '', tail = ''] = item.label.replace(/\([^)]*\)?/g, ' ').match(/^([^,]*),?(.*)$/s) ?? [];
  const expected = STATE_OF_SUBGROUP.get(item.subgroup ?? '') ?? STATE_OF_GROUP.get(item.group ?? '');
  return {
    item,
    words,
    heads: lower(head).split(/\sou\s/).map((name) => useful(split(name), NEUTRAL_HEAD)).filter((name) => name.length),
    state,
    apart: some(words, APART),
    rank: [
      FAMILY.get(item.group ?? '') ?? 0,
      COMMON.test(plain) ? 0 : 1,
      useful(split(tail), NEUTRAL_TAIL).length,
      expected && state !== expected ? 1 : 0,
      words.length,
      plain,
    ],
  };
}

/** Distance d'édition avec transposition ; s'arrête au-delà de `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      let cost = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cost = Math.min(cost, before[j - 2]! + 1);
      next.push(cost);
    }
    if (Math.min(...next) > max) return max + 1;
    before = row;
    row = next;
  }
  return row[b.length]!;
}

const NONE = 9;
/**
 * Accord du mot cherché avec un mot du libellé : 2 × palier + finesse, le plus petit est le meilleur.
 * Palier : 0 mot entier, 1 début de mot ou accents différents, 2 faute légère. Finesse : 1 si le pluriel diffère.
 */
function match(sought: Word, word: Word, typos: boolean): number {
  if (sought.root === word.root) {
    // Un accent tapé distingue « pâté » de « pâtes » ; sans accent, tout convient.
    const accents = sought.text === sought.folded || sought.accents === word.accents;
    return (accents ? 0 : 2) + (sought.folded === word.folded ? 0 : 1);
  }
  if (sought.folded.length >= 2 && word.folded.startsWith(sought.folded)) return 2;
  const max = !typos || sought.folded.length < 4 ? 0 : sought.folded.length < 8 ? 1 : 2;
  // Même initiale exigée : « œuf » ne ramène pas « bœuf ».
  if (max && sought.sound[0] === word.sound[0] && distance(sought.sound, word.sound, max) <= max) return 4;
  return NONE;
}

/** Les mots à trouver, sans l'état demandé : « riz » et « cuit » pour « riz cuit ». */
interface Wanted {
  sought: readonly Word[];
  state: State;
}

function want(words: readonly Word[]): Wanted {
  const named = words.filter(({ folded }) => !STOP.has(folded) && !RAW.has(folded) && !COOKED.has(folded));
  return { sought: named.length ? named : words, state: some(words, RAW) ? 'cru' : some(words, COOKED) ? 'cuit' : null };
}

/** La clé de tri, ou null s'il manque un mot. */
function keyOf({ sought, state }: Wanted, food: Prepared, typos: boolean): Key | null {
  let tier = 0;
  let finesse = 0;
  for (const word of sought) {
    let best = NONE;
    for (const other of food.words) best = Math.min(best, match(word, other, typos));
    if (best === NONE) return null;
    tier = Math.max(tier, best >> 1);
    finesse = Math.max(finesse, best & 1);
  }
  let coverage = 0;
  let first = 1;
  for (const name of food.heads) {
    const seen = name.map((other) => sought.some((word) => match(word, other, typos) < NONE));
    coverage = Math.max(coverage, seen.filter(Boolean).length / name.length);
    if (seen[0]) first = 0;
  }
  return [
    tier,
    state && food.state !== state ? 1 : 0,
    first,
    food.apart && !some(sought, APART) ? 1 : 0,
    -Math.round(coverage * 1000) / 1000,
    finesse,
    ...food.rank,
  ];
}

function compare(a: Key, b: Key): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1;
  return a.length - b.length;
}

/** Remplace les mots du quotidien par ceux de la table. */
function translate([first, second, ...rest]: readonly Word[]): Word[] {
  if (!first) return [];
  const pair = second && ALIASES.get(`${first.root} ${second.root}`);
  if (pair) return [...split(pair), ...translate(rest)];
  const alias = ALIASES.get(first.root);
  return [...(alias ? split(alias) : [first]), ...translate(second ? [second, ...rest] : [])];
}

/**
 * Les aliments qui ont tous les mots cherchés. Un produit ou un aliment personnel, sans groupe, répond aussi aux mots tels
 * que tapés : « nutella » cherche une pâte à tartiner dans la table, et le produit Nutella.
 */
function matching<T extends Searchable>(index: readonly Prepared<T>[], wanted: Wanted, typed: Wanted, typos: boolean): Hit<T>[] {
  return index.flatMap((food) => {
    let key = keyOf(wanted, food, typos);
    if (typed !== wanted && food.item.group === null) {
      const own = keyOf(typed, food, typos);
      if (own && (!key || compare(own, key) < 0)) key = own;
    }
    return key ? [{ item: food.item, key, close: false }] : [];
  });
}

const order = (x: Hit, y: Hit) => Number(x.close) - Number(y.close) || compare(x.key, y.key);

export function search<T extends Searchable>(query: string, index: readonly Prepared<T>[], limit = 20): Hit<T>[] {
  const words = split(query);
  if (!words.length) return [];
  const plain = words.filter(({ folded }) => !STOP.has(folded));
  const said = translate(plain);
  const typed = want(words);
  const wanted = said.every((word) => words.includes(word)) ? typed : want(said);

  let hits = matching(index, wanted, typed, false);
  if (hits.length < 3) hits = matching(index, wanted, typed, true);
  if (hits.length < 3 && wanted.sought.length > 1) {
    const found = new Set(hits.map((hit) => hit.item));
    for (const food of index) {
      if (found.has(food.item)) continue;
      const keys = wanted.sought.flatMap((word) => {
        const key = keyOf({ sought: [word], state: wanted.state }, food, false);
        return key?.[0] === 0 ? [{ key }] : [];
      });
      const [best] = keys.sort((x, y) => compare(x.key, y.key));
      if (best) hits.push({ item: food.item, key: [9 - keys.length, ...best.key], close: true });
    }
  }
  hits.sort(order);

  const usual = USUAL.get(plain.map((word) => word.root).join(' '));
  if (usual) {
    const form = want(split(usual));
    const [first] = matching(index, form, form, false).sort(order);
    if (first) hits = [first, ...hits.filter((hit) => hit.item !== first.item)];
  }
  return hits.slice(0, limit);
}
