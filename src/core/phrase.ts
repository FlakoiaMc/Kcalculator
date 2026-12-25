/**
 * « Décrire » sans Claude (A16) : une phrase tapée ou dictée devient une liste d'aliments et de quantités.
 * La dictée d'iOS ne ponctue pas : un aliment commence donc à chaque quantité, autant qu'aux virgules et aux « et ».
 */
import { baseUnit, quantityToAdd } from './measure.ts';
import { roundTo } from './numbers.ts';
import { fold, search, type Prepared } from './search.ts';
import type { Basis, FoodUnit, LineOrigin, Quantity, Searchable, UnitKind } from './types.ts';

/** Une mesure et ce qu'elle pèse d'ordinaire, en g ou ml, quand la fiche ne la connaît pas. */
interface Measure {
  label: string;
  amount: number;
  /** Ses mots, sans accents, au singulier. */
  words: string;
}
const MEASURES = {
  tranche: { label: 'tranche', amount: 30, words: 'tranche rondelle tartine' },
  cuillere_a_soupe: { label: 'cuillère à soupe', amount: 15, words: 'cas cs' },
  cuillere_a_cafe: { label: 'cuillère à café', amount: 5, words: 'cac cc' },
  verre: { label: 'verre', amount: 200, words: 'verre' },
  bol: { label: 'bol', amount: 250, words: 'bol' },
  poignee: { label: 'poignée', amount: 30, words: 'poignee' },
  pot: { label: 'pot', amount: 125, words: 'pot' },
  part: { label: 'part', amount: 150, words: 'part' },
  portion: { label: 'portion', amount: 150, words: 'portion' },
  assiette: { label: 'assiette', amount: 300, words: 'assiette' },
  tasse: { label: 'tasse', amount: 200, words: 'tasse' },
  canette: { label: 'canette', amount: 330, words: 'canette cannette' },
  carre: { label: 'carré', amount: 5, words: 'carre' },
  morceau: { label: 'morceau', amount: 30, words: 'morceau' },
  gousse: { label: 'gousse', amount: 5, words: 'gousse' },
} satisfies Record<string, Measure>;

export type SaidUnit = 'g' | 'ml' | keyof typeof MEASURES;

/** Un aliment de la phrase. null : l'utilisateur ne l'a pas dit. */
export interface Said {
  name: string;
  quantity: number | null;
  unit: SaidUnit | null;
}

/** Ce que la base répond à un nom : 3 un aliment qui porte ce nom, 2 un nom qui commence ainsi, 1 ces mots dans un libellé, 0 rien. */
export type Known = (name: string) => 0 | 1 | 2 | 3;

export function knownIn(foods: readonly Prepared<Searchable>[]): Known {
  return (name) => {
    const [hit] = search(name, foods, 1);
    if (!hit || hit.close || hit.key[0] !== 0) return 0;
    return hit.key[4] === -1 ? 3 : hit.key[2] === 0 ? 2 : 1;
  };
}

const pairs = (entries: readonly (readonly [string, number])[]) =>
  new Map(entries.flatMap(([words, value]) => words.split(' ').map((word) => [word, value] as const)));

const ONES = pairs([
  ...([['un une', 1], ['deux', 2], ['trois', 3], ['quatre', 4], ['cinq', 5], ['six', 6], ['sept', 7], ['huit', 8]] as const),
  ...([['neuf', 9], ['dix', 10], ['onze', 11], ['douze', 12], ['treize', 13], ['quatorze', 14], ['quinze', 15], ['seize', 16]] as const),
]);
const TENS = pairs([['trente', 30], ['quarante', 40], ['cinquante', 50], ['soixante', 60], ['septante', 70], ['huitante', 80], ['nonante', 90]]);
/** « une dizaine de », « trois quarts de ». */
const TIMES = pairs([['demi demie', 1 / 2], ['tiers', 1 / 3], ['quart quarts', 1 / 4], ['dizaine', 10], ['douzaine', 12], ['quinzaine', 15], ['vingtaine', 20]]);
const WEIGHTS = new Map<string, readonly [SaidUnit, number]>([
  ...['g', 'gr', 'gramme', 'grammes'].map((word) => [word, ['g', 1]] as const),
  ...['kg', 'kilo', 'kilos', 'kilogramme', 'kilogrammes'].map((word) => [word, ['g', 1000]] as const),
  ...['ml', 'millilitre', 'millilitres'].map((word) => [word, ['ml', 1]] as const),
  ...['cl', 'centilitre', 'centilitres'].map((word) => [word, ['ml', 10]] as const),
  ...['l', 'litre', 'litres'].map((word) => [word, ['ml', 1000]] as const),
]);
const UNITS = new Map(
  Object.entries(MEASURES).flatMap(([unit, { words }]) =>
    words.split(' ').flatMap((word) => [word, `${word}s`, `${word}x`].map((form) => [form, unit as SaidUnit] as const)),
  ),
);

const OF = new Set(['de', "d'", 'du', 'des']);
const TO = new Set(['a', 'au', 'aux']);
const ARTICLES = new Set([...OF, 'le', 'la', 'les', "l'", 'mon', 'ma', 'mes', 'ce', 'cet', 'cette', 'ces']);
const SIZES = new Set('petit petite petits petites grand grande grands grandes gros grosse grosses bon bonne bons bonnes beau belle'.split(' '));
/** « salade du chef », « crème de la ferme » : là, l'article ne commence pas un aliment. */
const PLACES = new Set('jour chef jardin marche terroir midi soir matin maison mer ferme veille cantine montagne'.split(' '));
const NEXT = new Set(['et', 'avec', 'plus', 'puis', 'ensuite', '+', '&']);
const LINKING = new Set([...OF, ...TO, 'en', 'sans', 'et']);
const SOME = new Set(['quelques', 'plusieurs']);

const INTRO = new RegExp(
  [
    "aujourd'hui|hier(?: soir| midi| matin)?|ce (?:midi|matin|soir)|(?:à|a) midi|midi|(?:au|pour le|le|du) (?:petit[- ]d[ée]jeuner|petit[- ]d[ée]j|d[ée]jeuner|d[iî]ner|go[ûu]ter)",
    "(?:à|a|vers) \\d{1,2} ?h(?:eures?)?(?: ?\\d{2})?",
    "(?:j'ai|on a|j'avais|je viens de|j'ai aussi|je) (?:re)?(?:mang[ée]r?|pris|prendre|bu|boire|mange|prends|bois)",
    "mang[ée]|il y avait|en (?:entr[ée]e|dessert|plat)|comme (?:entr[ée]e|dessert|plat)|accompagn[ée]e?s? (?:de|d')",
    "environ|[àa] peu pr[èe]s|aussi|alors|donc|euh|voil[àa]|voici|enfin",
  ].join('|'),
  'giu',
);
/** Des noms qui portent un nombre. */
const NAMED = /(quatre)[- ](quarts?|fromages|saisons|[ée]pices)|(mille)[- ]?(feuilles?)|(trois|cinq|sept|3|4|5|7) (fromages|saisons|c[ée]r[ée]ales|chocolats)/giu;
const GLUE = '\u0001'; // le temps du découpage, un nom à nombre n'est qu'un mot
const HALVES: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5' };
const TOKENS = /\d+[.,]\d+ ?%|\d+ ?%|\d+\/\d+|\d+(?:[.,]\d+)?|[cdjlmnst]'|[\p{L}\u0001]+(?:[-'&][\p{L}\p{N}\u0001]+)*|[&+,;.\n]/giu;

/** La phrase en mots : « l'huile » en deux, « 150g » en deux, « 3,2 % » en un seul. */
function split(text: string): string[] {
  const plain = text
    .normalize('NFC')
    .replace(/[’ʼ]/g, "'")
    .replace(/[½⅓⅔¼¾⅕]/g, (sign) => ` ${HALVES[sign]} `)
    .replace(/\b(\d{1,3}) (\d{3})(?!\d)/g, '$1$2')
    .replace(/[()]/g, ' ')
    .replace(new RegExp(`(?<![\\p{L}\\p{N}'-])(?:${INTRO.source})(?![\\p{L}\\p{N}-])`, 'giu'), ' , ')
    .replace(/\bc\.? ?[àa]\.? ?s(?:oupe)?\b\.?/giu, 'cas')
    .replace(/\bc\.? ?[àa]\.? ?c(?:af[ée])?(?!\p{L})\.?/giu, 'cac')
    .replace(/\bcuil(?:l?\.|l[ée]r[ée]es?|l[èe]res?|lers?)(?: [àa] (soupe|caf[ée]|th[ée]|dessert))?/giu, (_, of?: string) => (/^[ct]/i.test(of ?? '') ? 'cac' : 'cas'))
    .replace(NAMED, (name) => name.replace(/[- ]/, GLUE).replace(/^mille(?=f)/i, `mille${GLUE}`));
  return (plain.match(TOKENS) ?? []).flatMap((word) => {
    // « quatre-vingt-dix », « demi-avocat » : des nombres liés par des traits.
    const parts = word.split('-');
    return parts.length > 1 && isNumber(fold(parts[0]!)) ? parts : word;
  });
}

const isNumber = (word: string) => /^\d/.test(word) || ONES.has(word) || TENS.has(word) || ['vingt', 'vingts', 'cent', 'cents', 'mille', 'demi', 'demie'].includes(word);
/** « un verre et demi de lait » : la quantité continue. */
const isHalf = (words: readonly string[], at: number) => words[at] === 'et' && /^(demie?|quart)$/.test(words[at + 1] ?? '');
const isEnd = (word: string | undefined) => word === undefined || /^[,;.\n]$/.test(word) || NEXT.has(word);

const decimal = (text: string) => {
  const [over = '', under] = text.replace(',', '.').split('/');
  return under ? Number(over) / (Number(under) || 1) : Number(over);
};

/** « la moitié d'une poire » : ce « une » ne compte pas une poire de plus. */
const past = (words: readonly string[], at: number) => (OF.has(words[at] ?? '') && /^une?$/.test(words[at + 1] ?? '') ? at + 2 : at);

/** Le nombre qui commence au mot `at`, en chiffres ou en lettres, et le mot qui le suit. */
function numberAt(words: readonly string[], at: number): { value: number; next: number } | null {
  const first = words[at] ?? '';
  let next = at;
  let value: number | undefined;
  if (/^\d[^%]*$/.test(first)) {
    value = decimal(first);
    next++;
    if (/^\d+\/\d+$/.test(words[next] ?? '') && !first.includes('/')) value += decimal(words[next++]!); // « 1 1/2 »
  } else {
    let thousands = 0;
    let sum = 0; // sous mille
    for (; next < words.length; next++) {
      const word = words[next]!;
      const [rest, tens] = [sum % 100, sum % 10 === 0];
      const one = ONES.get(word);
      if (one !== undefined && (rest === 0 || (tens && rest !== 10 && one < (rest === 60 || rest === 80 ? 17 : 10)) || (rest % 20 === 10 && one > 6 && one < 10)))
        sum += one;
      else if (TENS.has(word) && rest === 0) sum += TENS.get(word)!;
      else if (/^vingts?$/.test(word) && (rest === 0 || rest === 4)) sum += rest ? 76 : 20;
      else if (/^cents?$/.test(word) && sum < 10) sum = (sum || 1) * 100;
      else if (word === 'mille' && !thousands) [thousands, sum] = [(sum || 1) * 1000, 0];
      else if (word === 'et' && rest >= 20 && tens && /^(une?|onze)$/.test(words[next + 1] ?? '')) continue;
      else break;
    }
    if (next > at) value = thousands + sum;
  }
  if (value === undefined) {
    if (/^demie?$/.test(first)) return { value: 0.5, next: at + 1 };
    if (first === 'moitie') return { value: 0.5, next: past(words, at + 1) };
    if (SOME.has(first)) return { value: 3, next: at + 1 };
    return null;
  }
  const times = TIMES.get(words[next] ?? '');
  if (times) return { value: value * times, next: past(words, next + 1) };
  // « 2 ou 3 noix » : entre les deux.
  if (/^(ou|a)$/.test(words[next] ?? '')) {
    const other = numberAt(words, next + 1);
    if (other) return { value: (value + other.value) / 2, next: other.next };
  }
  return { value, next };
}

/** La mesure au mot `at`, si c'en est une : « pot de yaourt », mais pas « pot au feu ». */
function unitAt(words: readonly string[], at: number, counted: boolean): { unit: SaidUnit; times: number; next: number } | null {
  const word = words[at] ?? '';
  const weight = WEIGHTS.get(word);
  if (weight) return counted ? { unit: weight[0], times: weight[1], next: at + 1 } : null;
  const unit = UNITS.get(word);
  if (!unit) return SIZES.has(word) && UNITS.has(words[at + 1] ?? '') ? unitAt(words, at + 1, counted) : null;
  const after = words[at + 1] ?? '';
  return !TO.has(after) && (counted || OF.has(after)) ? { unit, times: 1, next: at + 1 } : null;
}

interface Piece extends Omit<Said, 'name'> {
  words: string[];
  /** « et » ou « avec », s'il suit l'aliment d'avant : la base dira si les deux n'en font qu'un. */
  link?: string;
}

const isBare = ({ quantity, unit }: Piece) => quantity === null && unit === null;
/** Un nom sans l'article du début ni le mot de liaison resté au bout. */
function nameOf(words: readonly string[]): string {
  const from = words.findIndex((word) => !ARTICLES.has(fold(word)) && fold(word) !== 'x');
  const to = words.findLastIndex((word) => !ARTICLES.has(fold(word)) && !TO.has(fold(word)) && !['x', 'en'].includes(fold(word)));
  if (from < 0) return '';
  return words
    .slice(from, to + 1)
    .map((word) => (word.endsWith("'") ? word : `${word} `))
    .join('')
    .replaceAll(GLUE, ' ')
    .replace(/(\d) ?%/g, '$1 %')
    .trim();
}

/** `known` : ce que la base connaît, pour ne pas couper un nom qu'elle porte, et couper ceux qu'elle n'a qu'un à un. */
export function parsePhrase(text: string, known: Known = () => 1): Said[] {
  const typed = split(text);
  const words = typed.map(fold);
  const pieces: Piece[] = [];
  let piece: Piece | undefined;
  let link: string | undefined;
  const start = (given: Partial<Piece> = {}) => {
    piece = { words: [], quantity: null, unit: null, ...(link && { link }), ...given };
    link = undefined;
    pieces.push(piece);
    return piece;
  };

  for (let at = 0; at < words.length; ) {
    const word = words[at]!;
    const before = piece?.words.length ? fold(piece.words.at(-1)!) : '';
    const more = piece && isHalf(words, at) && TIMES.get(words[at + 1]!);
    if (more && piece) {
      piece.quantity = (piece.quantity ?? 1) + more;
      at += 2;
      if (OF.has(words[at] ?? '') && !piece.words.length) at++;
      continue;
    }
    if (isEnd(word)) {
      if (word === 'et' && words[at + 1] === 'sans' && piece) piece.words.push(typed[at]!);
      else {
        link = NEXT.has(word) && piece?.words.length ? typed[at]! : undefined;
        piece = undefined;
      }
      at++;
      continue;
    }
    if (word === 'un' && words[at + 1] === 'peu') {
      start();
      at += 2;
      continue;
    }
    const number = numberAt(words, at + (word === 'la' && words[at + 1] === 'moitie' ? 1 : 0));
    if (number && !TO.has(before)) {
      let { value, next } = number;
      const measure = unitAt(words, next, true);
      const weighed = measure && WEIGHTS.has(words[measure.next - 1]!);
      if (measure) [value, next] = [value * measure.times, measure.next];
      const last = isEnd(words[next]);
      if (piece && before) {
        if (OF.has(before) && !weighed) {
          at = number.next; // « omelette de 3 œufs » : le nombre appartient à l'omelette
          continue;
        }
        // « riz 150 g », « deux steaks de 150 g », « œufs x2 » : la quantité après le nom.
        const behind = OF.has(before) || (!OF.has(words[next] ?? '') && (piece.quantity === null ? weighed || last : weighed && last && !piece.unit));
        if (behind && (!weighed || piece.unit !== 'g')) {
          piece.quantity = weighed ? (piece.quantity ?? 1) * value : value;
          piece.unit = measure?.unit ?? null;
          at = next;
          if (!last) piece = undefined;
          continue;
        }
      }
      // « deux tartines », sans rien derrière : le mot est l'aliment, pas sa mesure.
      const alone = measure && !weighed && last && !isHalf(words, next);
      start({ quantity: alone ? number.value : value, unit: alone ? null : (measure?.unit ?? null) });
      at = alone ? number.next : next;
      if (alone) {
        piece!.words.push(...typed.slice(at, next));
        at = next;
        continue;
      }
      if (isHalf(words, at)) continue;
      while (OF.has(words[at] ?? '') || (OF.has(words[at - 1] ?? '') && ['la', "l'"].includes(words[at] ?? ''))) at++;
      continue;
    }
    // « du riz du poulet » : un article partitif commence un aliment, sauf « salade du chef ».
    const partitive = word === 'du' || word === 'des' || (word === 'de' && ['la', "l'"].includes(words[at + 1] ?? ''));
    const subject = words[at + (word === 'de' ? 2 : 1)] ?? '';
    if (partitive && before && !PLACES.has(subject)) piece = undefined;
    const measure = !piece?.words.length && unitAt(words, at, false);
    if (measure) {
      start({ quantity: 1, unit: measure.unit });
      at = measure.next + 1;
      continue;
    }
    (piece ?? start()).words.push(typed[at]!);
    at++;
  }
  return gather(pieces, known);
}

function gather(pieces: readonly Piece[], known: Known): Said[] {
  const found: Said[] = [];
  let previous: Piece | undefined;
  for (const piece of pieces) {
    const name = nameOf(piece.words);
    if (!name) continue;
    const last = found.at(-1);
    const whole = last && `${last.name} ${piece.link} ${name}`;
    // « saucisse et lentilles » : un plat de la base, si rien ne pèse le second à part.
    if (whole && previous && /^(et|avec)$/i.test(piece.link ?? '') && isBare(piece) && !ARTICLES.has(fold(piece.words[0]!)) && known(whole) === 3) {
      last.name = whole;
      continue;
    }
    const [first, ...others] = apart(sized(name, known), known);
    found.push({ name: first!, quantity: piece.quantity === null ? null : roundTo(piece.quantity, 2), unit: piece.unit });
    for (const other of others) found.push({ name: other, quantity: null, unit: null });
    previous = piece;
  }
  return found;
}

/** « petite pomme » se cherche « pomme » ; « petit suisse » garde son nom. */
function sized(name: string, known: Known): string {
  const [size = '', ...rest] = name.split(' ');
  return rest.length && SIZES.has(fold(size)) && !known(name) && known(rest.join(' ')) ? rest.join(' ') : name;
}

/** « riz poulet haricots verts », dicté d'un trait : coupé seulement si chaque morceau est le début du nom d'un aliment. */
function apart(name: string, known: Known): string[] {
  const words = name.split(' ');
  if (words.length < 2 || words.length > 8 || known(name)) return [name];
  const cut = (from: number): string[] | null => {
    if (from === words.length) return [];
    for (let to = words.length; to > from; to--) {
      if (LINKING.has(fold(words[to - 1]!)) || LINKING.has(fold(words[to] ?? ''))) continue; // « salade de | tomates »
      const part = words.slice(from, to).join(' ');
      if (known(part) < (from ? 2 : 1)) continue;
      const rest = cut(to);
      if (rest) return [part, ...rest];
    }
    return null;
  };
  return cut(0) ?? [name];
}

// ------------------------------------------------------------- Peser

const KINDS: Partial<Record<SaidUnit, UnitKind>> = {
  ...{ tranche: 'tranche', cuillere_a_soupe: 'cuillere_a_soupe', cuillere_a_cafe: 'cuillere_a_cafe', verre: 'verre', bol: 'bol', poignee: 'poignee' },
};
const PARTS: Record<string, number> = { '½': 1 / 2, '⅓': 1 / 3, '¼': 1 / 4, '⅕': 1 / 5 };

/** « ½ avocat » de 75 g : un avocat de 150 g. */
function whole({ label, amount }: FoodUnit): { label: string; amount: number } {
  const part = PARTS[label[0]!];
  return part ? { label: label.slice(1).replace(/^ *(de |d')?/, ''), amount: roundTo(amount / part, 1) } : { label, amount };
}

/**
 * La quantité à noter. Une mesure de la fiche d'abord, sinon son poids usuel. « assumed » : l'appli a supposé un poids, la
 * relecture le signale (I9).
 */
export function amountOf(
  { quantity, unit }: Said,
  basis: Basis,
  units: readonly FoodUnit[],
  usual: Quantity = quantityToAdd(basis, units),
): { quantity: Quantity; origin: LineOrigin } {
  const measured = (unit_label: string, unit_amount: number, origin: LineOrigin) => ({
    quantity: { quantity: quantity ?? 1, unit_label, unit_amount },
    origin,
  });
  if (quantity === null || !(quantity > 0)) return { quantity: usual, origin: 'assumed' };
  const ordered = units.filter(({ origin }) => origin !== 'package').toSorted((a, b) => a.position - b.position);
  const base = baseUnit(basis).label;
  if (unit === 'g' || unit === 'ml')
    return basis === 'piece' ? { quantity: quantityToAdd('piece', []), origin: 'assumed' } : measured(unit, 1, 'given');
  if (unit) {
    const word = new RegExp(`(^|[^\\p{L}])${fold(MEASURES[unit].label)}`, 'u');
    const own = ordered.find(({ kind }) => kind === KINDS[unit]) ?? ordered.find(({ label }) => word.test(fold(label)));
    if (own) return measured(own.label, own.amount, 'given');
    return basis === 'piece' ? measured(base, 1, 'assumed') : measured(MEASURES[unit].label, MEASURES[unit].amount, 'assumed');
  }
  if (basis === 'piece') return measured(base, 1, 'given');
  const own = ordered.find(({ kind }) => kind === 'piece') ?? ordered.find(({ label }) => PARTS[label[0]!]);
  if (own) return measured(whole(own).label, whole(own).amount, 'given');
  // Ni pièce ni mesure dite : « une soupe » prend la première mesure de la fiche, « une pizza » ses 100 g.
  const { unit_label, unit_amount } = quantityToAdd(basis, ordered);
  return ordered.length ? measured(unit_label, unit_amount, 'assumed') : measured(baseUnit('piece').label, 100, 'assumed');
}
