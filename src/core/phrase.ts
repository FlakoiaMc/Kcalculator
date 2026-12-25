/**
 * « Décrire » sans Claude (A16) : une phrase tapée ou dictée devient une liste d'aliments et de quantités.
 * La dictée d'iOS ne ponctue pas : un aliment commence donc à chaque quantité, autant qu'aux virgules et aux « et ».
 */
import { baseUnit, PORTIONS, quantityToAdd } from './measure.ts';
import { roundTo } from './numbers.ts';
import { brandAs, doseOf, isDose, measuredOf, pieceOf, roots, spokenAs } from './pieces.ts';
import { fold, search, type Prepared } from './search.ts';
import type { Basis, FoodUnit, LineOrigin, Quantity, Searchable, UnitKind } from './types.ts';

/** Une mesure et ce qu'elle pèse d'ordinaire, en g ou ml, quand la fiche ne la connaît pas. */
interface Measure {
  label: string;
  amount: number;
  /** Ses mots, sans accents, au singulier. */
  words: string;
  /** Ce qui doit suivre « de » pour que le mot soit une mesure : « filet d'huile », mais « filet de poulet ». */
  only?: RegExp;
}
const FAT = /^(beurre|margarine|graisse|creme)/;
const MEASURES = {
  tranche: { label: 'tranche', amount: 30, words: 'tranche rondelle' },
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
  carre: { label: 'carré', amount: 5, words: 'carre', only: /^(?!agneau|porc|veau)/ },
  morceau: { label: 'morceau', amount: 30, words: 'morceau' },
  gousse: { label: 'gousse', amount: 5, words: 'gousse' },
  boule: { label: 'boule', amount: 50, words: 'boule', only: /^(?!pain|campagne)/ },
  louche: { label: 'louche', amount: 150, words: 'louche' },
  bouteille: { label: 'bouteille', amount: 500, words: 'bouteille' },
  coupe: { label: 'coupe', amount: 120, words: 'coupe coupelle' },
  sachet: { label: 'sachet', amount: 30, words: 'sachet', only: /^(chip|bonbon|biscuit|gateau|amande|noi|cacahuete|fruit|cereale)/ },
  pincee: { label: 'pincée', amount: 0.5, words: 'pincee' },
  filet: { label: 'filet', amount: 5, words: 'filet trait', only: /^(huile|vinaigre|citron|jus|miel|sirop|sauce|creme|lait)/ },
  nuage: { label: 'nuage', amount: 15, words: 'nuage goutte', only: /^(lait|creme|huile)/ },
  pinte: { label: 'pinte', amount: 500, words: 'pinte' },
  bolee: { label: 'bolée', amount: 200, words: 'bolee' },
  paquet: { label: 'paquet', amount: 100, words: 'paquet', only: /^(chip|bonbon|biscuit|gateau|amande|noi|cacahuete|fruit|crepe|madeleine)/ },
  demi: { label: 'demi', amount: 250, words: 'demi\u0001' }, // « un demi » de bière, écrit ainsi par split()
  oeuf: { label: 'œuf', amount: 50, words: 'oeuf\u0001' }, // « omelette de trois œufs »
  noisette: { label: 'noisette', amount: 5, words: 'noisette', only: FAT },
  noix: { label: 'noix', amount: 10, words: 'noi noix', only: FAT },
} satisfies Record<string, Measure>;
const ONLY: Partial<Record<string, RegExp>> = Object.fromEntries(
  Object.entries(MEASURES).flatMap(([unit, measure]) => ('only' in measure ? [[unit, measure.only]] : [])),
);

export type SaidUnit = 'g' | 'ml' | keyof typeof MEASURES;

/** Un aliment de la phrase. null : l'utilisateur ne l'a pas dit. */
export interface Said {
  /** Ce qu'il faut chercher. */
  name: string;
  /** Ce qui a été dit, s'il faut chercher autre chose : « twix » est une barre chocolatée. C'est lui qui se pèse. */
  heard?: string;
  /** Rien dans la base ne lui ressemble assez : mieux vaut « ? » qu'un voisin (I11). */
  missing?: true;
  quantity: number | null;
  unit: SaidUnit | null;
}

/** Ce que la base répond à un nom : 3 un aliment qui porte ce nom, 2 un nom qui commence ainsi, 1 ces mots dans un libellé, -1 à une faute près, 0 rien. */
export type Known = (name: string) => -1 | 0 | 1 | 2 | 3;

const single = (word: string) => word.replace(/(.)\1+/g, '$1');
/** Une seule faute, lettres doublées à part : « brocolli », mais pas « pringles » pour « prince ». */
function isTypo(a: string, b: string): boolean {
  let from = 0;
  while (from < a.length && a[from] === b[from]) from++;
  const [x, y] = [a.slice(from), b.slice(from)];
  return x === y || x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
/**
 * La recherche tolère deux lettres, assez pour lire « taro » dans « tacos » : ici personne ne choisit, il faut être plus sûr.
 * `least` : les lettres d'un mot assez long pour porter une faute.
 */
const isNear = (name: string, label: string, least: number) => {
  const words = roots(label);
  return roots(name).every((word) =>
    words.some((other) => other === word || (word.length > 2 && other.startsWith(word)) || (word.length >= least && isTypo(single(word), single(other)))),
  );
};

/** Un nom de plat, tel qu'on le reconnaît dans une phrase : « la moussaka » et « Moussakas » sont le même. */
export const dishKey = (name: string): string => roots(name).join(' ');

/** `dishes` : les plats dont l'appli connaît les aliments. Leur nom entier ne se coupe pas non plus. */
export function knownIn(foods: readonly Prepared<Searchable>[], dishes: ReadonlyMap<string, unknown> = new Map()): Known {
  const seen = new Map<string, ReturnType<Known>>(); // le découpage repose les mêmes questions
  const look: Known = (name) => {
    if (dishes.has(dishKey(name))) return 3;
    const [hit] = search(name, foods, 1);
    if (!hit || hit.close) return 0;
    if (hit.key[0] !== 0) return isNear(name, hit.item.label, hit.key[2] === 0 ? 5 : 7) ? -1 : 0;
    return hit.key[4] === -1 ? 3 : hit.key[2] === 0 ? 2 : 1;
  };
  return (name) => {
    const answer = seen.get(name) ?? look(name);
    seen.set(name, answer);
    return answer;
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
const TIMES = pairs([['demi demie', 1 / 2], ['tiers', 1 / 3], ['quart quarts', 1 / 4], ['dizaine', 10], ['douzaine', 12], ['quinzaine', 15], ['vingtaine', 20], ['trentaine', 30], ['centaine', 100]]);
const WEIGHTS = new Map<string, readonly [SaidUnit, number]>([
  ...['g', 'gr', 'gramme', 'grammes'].map((word) => [word, ['g', 1]] as const),
  ...['kg', 'kilo', 'kilos', 'kilogramme', 'kilogrammes'].map((word) => [word, ['g', 1000]] as const),
  ...['livre', 'livres'].map((word) => [word, ['g', 500]] as const),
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
/** « une tranche fine de jambon », « une cuillère bombée de sucre ». */
const SHAPES = /^(fine?s?|epais(ses?)?|moyen(ne)?s?|pleine?s?|bombees?|rases?|genereu(x|ses?)|petite?s?|grande?s?|gros(ses?)?|bonn?e?s?)$/;
/** « deux tartines beurrées » : du pain, comme on le tranche. */
const TOASTS = /^(?:(?:petite|grande|grosse|bonne|belle)s? )?tartines?(?!\p{L}) ?/iu;
const TOASTED = /^(?:(?:beurr|grill|toast|dor)(?:é|ee)e?s?(?: |$))+/iu; // « tartine beurre » porte du beurre
const BREAD = /^(pain|baguette|brioche|seigle|campagne|complet|mie|cereales|biscotte)(?!\p{L})/u;
/** « salade du chef », « crème de la ferme » : là, l'article ne commence pas un aliment. */
const PLACES = new Set('jour chef jardin marche terroir midi soir matin maison mer ferme veille dimanche cantine montagne'.split(' '));
const NEXT = new Set(['et', 'avec', 'plus', 'puis', 'ensuite', '+', '&']);
const LINKING = new Set([...OF, ...TO, 'en', 'sans', 'et']);
const SOME = new Set(['quelques', 'plusieurs']);
/** « riz non pâtes » se reprend ; « yaourt non sucré » décrit. */
const NOT_A = /^(sucre|sale|gra|fume|cuit|pele|epluche|ecreme|pasteurise|alcoolise|traite|bio|allege)/;
/** Là, un parfum ou une garniture n'est pas un aliment de plus : « makis saumon », « glace vanille chocolat ». */
const FILLED = new RegExp(
  '^(?:makis?|sushis?|californias?|sandwich(?:e?s)?|paninis?|wraps?|burritos?|tacos?|bagels?|pizzas?|smoothies?|milkshakes?|glaces?|sorbets?|magnums?|esquimaux?|cornets?|the|tisane|infusion|poke bowls?|donuts?|cookies?|muffins?|macarons?|tartes?|quiches?)' +
    "(?: (?:au |aux |a la |a l'|de |et )?(?:saumon|thon|poulet|boeuf|jambon|fromage|chevre|avocat|crevettes?|legumes|vanille|chocolat|fraises?|framboises?|cafe|caramel|pistache|citron|banane|mangue|coco|menthe|noisettes?|amandes?|pommes?(?! de)|poires?|peche|abricots?|cerises?|orange))+(?= |$)",
);
/** « pavé de saumon » : du saumon. La table ne connaît pas toujours le morceau. */
const CUTS = /^(?:pav[ée]|dos|carr[ée]|filet|darne|grappe|r[ôo]ti|c[ôo]te|cuisse|[ée]minc[ée]|lamelle|quartier|d[ée]|branche|botte|barquette|plateau|panier|feuille|bout|reste)s? (?:de |d'|du )(?:la |l')?/iu;
const COUNT = "\\d+|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix";

const INTRO = new RegExp(
  [
    "aujourd'hui|hier(?: soir| midi| matin)?|(?:ce|le|au|vers) (?:midi|matin|soir)|(?:à|a) midi|midi|(?:dans|pendant) la (?:matin[ée]e|soir[ée]e|journ[ée]e|nuit)|cette nuit|(?:dans )?(?:l'|cet )apr[èe]s[- ]midi|en (?:fin de |d[ée]but de )?(?:matin[ée]e|soir[ée]e|journ[ée]e)|(?:au|du) r[ée]veil|au (?:resto|restaurant|bureau)|(?:à|a) la cantine|(?:au|pour le|le|du) (?:petit[- ]d[ée]jeuner|petit[- ]d[ée]j|d[ée]jeuner|d[iî]ner|go[ûu]ter)",
    "(?:à|a|vers) \\d{1,2} ?h(?:eures?)?(?: ?\\d{2})?",
    "(?:j'ai|on a|j'avais|je viens de|j'ai aussi|je) (?:re)?(?:mang[ée]r?|pris|prendre|bu|boire|mange|prends|bois)",
    "mang[ée]|il y avait|en (?:entr[ée]e|dessert|plat)|comme (?:entr[ée]e|dessert|plat)|accompagn[ée]e?s? (?:de|d')",
    "environ|[àa] peu pr[èe]s|aussi|alors|donc|euh|voil[àa]|voici|en tout|sur le pouce",
    "(?:j'ai |on a )?saut[ée] (?:le |mon )?(?:petit[- ]d[ée]jeuner|petit[- ]d[ée]j|d[ée]jeuner|d[iî]ner|go[ûu]ter|repas)|(?:je )?n'ai rien (?:mang[ée]|pris|bu)",
    `(?:juste|seulement)(?= (?:${COUNT}|du|des|de la|le|la|les) )`,
    `sur(?= (?:${COUNT}|du|des|de la|de l'|le|la|les|mon|ma) )`,
  ].join('|'),
  'giu',
);
/** Des noms qui portent un nombre. */
const NAMED = /(quatre)[- ](quarts?|fromages|saisons|[ée]pices)|(mille)[- ]?(feuilles?)|(demi)[- ]?([ée]cr[ée]m[ée]e?s?|sel)(?!\p{L})|(trois|cinq|sept|3|4|5|7) (fromages|saisons|c[ée]r[ée]ales|chocolats)/giu;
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
    .replace(/×/g, ' x ')
    .replace(/\b1\/2[- ]?(?=[ée]cr[ée]m|sel(?!\p{L}))/giu, 'demi-')
    .replace(/(?<!\p{L})(?:euh )?(?:non,? ?)?(?:pardon|je veux dire|je voulais dire|ou plut[ôo]t|en fait)(?!\p{L})/giu, ' non ')
    .replace(new RegExp(`(?<!\\p{L})(${COUNT}) demis?(?: de)?(?: bi[èe]res?| pression)?(?= *(?:$|[,;.\\n]| et | avec | puis ))`, 'giu'), `$1 demi${GLUE} de bière`)
    .replace(new RegExp(`omelette (?:de |d'|(?:à|a|aux?) )(${COUNT}) (?:œ|oe)ufs?`, 'giu'), `$1 oeuf${GLUE} de omelette`)
    .replace(new RegExp(`glaces?,? (?:de |à |a |avec )?(${COUNT}) boules?(?: de | d'| à la | a la | au )?`, 'giu'), '$1 boules de glace ')
    .replace(/(?<!\p{L})plat(?= de (?!r[ée]sistance))/giu, 'assiette')
    .replace(/(?<!\p{L})moules[- ]frites?(?!\p{L})/giu, 'moules marinières , frites')
    .replace(/(?<!(?:sandwich|panini|pizza|tarte|wrap|bruschetta)(?:e?s)? (?:aux? )?)(?<!\p{L})(?:salade de )?(tomates?)[- ](?:et |à la )?mozza(?:rella)?(?!\p{L})/giu, '$1 , mozzarella')
    .replace(new RegExp(`(?<![\\p{L}\\p{N}'-])(?:${INTRO.source})(?![\\p{L}\\p{N}-])`, 'giu'), ' , ')
    .replace(/\bc\.? ?[àa]\.? ?s(?:oupe)?\b\.?/giu, 'cas')
    .replace(/\bc\.? ?[àa]\.? ?c(?:af[ée])?(?!\p{L})\.?/giu, 'cac')
    .replace(/\bcuil(?:l?\.|l[ée]r[ée]es?|l[èe]res?|lers?)(?: [àa] (soupe|caf[ée]|th[ée]|dessert))?/giu, (_, of?: string) => (/^[ct]/i.test(of ?? '') ? 'cac' : 'cas'))
    .replace(NAMED, (name) => name.replace(/[- ]/, GLUE).replace(/^(mille|demi)(?=[fseé])/i, `$1${GLUE}`));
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

const isTimes = (word: string | undefined) => word === 'x' || word === 'fois';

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
  let times = 1; // « une demi-douzaine » : l'un puis l'autre
  while (TIMES.has(words[next] ?? '')) times *= TIMES.get(words[next++]!)!;
  if (times !== 1) return { value: value * times, next: past(words, next) };
  // « 2 fois 100 g », « 2 x 100 g », « deux fois du riz ».
  if (isTimes(words[next])) {
    const other = numberAt(words, next + 1);
    return other ? { value: value * other.value, next: other.next } : { value, next: next + 1 };
  }
  // « 2 ou 3 noix » : entre les deux.
  if (/^(ou|a)$/.test(words[next] ?? '')) {
    const other = numberAt(words, next + 1);
    if (other) return { value: (value + other.value) / 2, next: other.next };
  }
  return { value, next };
}

interface Found {
  unit: SaidUnit;
  times: number;
  next: number;
}

/** La mesure au mot `at`, si c'en est une : « pot de yaourt », mais pas « pot au feu ». */
function unitAt(words: readonly string[], at: number, counted: boolean): Found | null {
  const word = words[at] ?? '';
  const weight = WEIGHTS.get(word);
  if (weight) return counted ? { unit: weight[0], times: weight[1], next: at + 1 } : null;
  const unit = UNITS.get(word);
  if (!unit) return SIZES.has(word) && UNITS.has(words[at + 1] ?? '') ? unitAt(words, at + 1, counted) : null;
  let next = at + 1;
  if (SHAPES.test(words[next] ?? '') && OF.has(words[next + 1] ?? '')) next++;
  const after = words[next] ?? '';
  const only = ONLY[unit];
  if (only && !(OF.has(after) && only.test(words[next + (/^(la|l')$/.test(words[next + 1] ?? '') ? 2 : 1)] ?? ''))) return null;
  return !TO.has(after) && (counted || OF.has(after)) ? { unit, times: 1, next } : null;
}

/** « 1 kg 200 », « 1 l 5 », « 1 kg 200 g » : la suite d'un poids, en g ou ml. `last` : le nom est déjà dit, rien ne doit suivre. */
function restAt(words: readonly string[], { unit, times, next }: Found, last: boolean): { value: number; next: number } | null {
  const number = times === 1000 ? numberAt(words, next) : null;
  if (!number || !Number.isInteger(number.value) || number.value >= 1000) return null;
  const small = unitAt(words, number.next, true);
  const weighed = small?.unit === unit && small.times < 1000 && small;
  const end = weighed ? weighed.next : number.next;
  if (!isEnd(words[end]) && (last || (!weighed && !OF.has(words[end]!) && number.value < 100))) return null;
  // Dit sans unité, c'est une décimale : « 1 l 5 » fait 1,5 l, « 1 kg 200 » 1,2 kg.
  return { value: weighed ? number.value * weighed.times : (number.value / 10 ** String(number.value).length) * 1000, next: end };
}

interface Piece extends Omit<Said, 'name'> {
  words: string[];
  /** « un kilo et demi » : la moitié de 1000 g. */
  per?: number;
  /** « quelques » : une petite poignée, à compter selon ce que pèse la pièce. */
  some?: boolean;
  /** « pas de dessert » : à ne pas noter. */
  none?: boolean;
  /** Après « non », remplace l'aliment d'avant ; après « enfin », seulement s'il porte le même nom. */
  instead?: 'non' | 'enfin';
  /** « et » ou « avec », s'il suit l'aliment d'avant : la base dira si les deux n'en font qu'un. */
  link?: string;
}

const isBare = ({ quantity, unit }: Piece) => quantity === null && unit === null;
/** Un nom sans l'article du début ni le mot de liaison resté au bout. */
function nameOf(words: readonly string[]): string {
  const from = words.findIndex((word) => !ARTICLES.has(fold(word)) && !isTimes(fold(word)));
  const to = words.findLastIndex((word) => !ARTICLES.has(fold(word)) && !TO.has(fold(word)) && fold(word) !== 'en' && !isTimes(fold(word)));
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
  let instead: Piece['instead'];
  const start = (given: Partial<Piece> = {}) => {
    piece = { words: [], quantity: null, unit: null, ...(link && { link }), ...(instead && { instead }), ...given };
    link = instead = undefined;
    pieces.push(piece);
    return piece;
  };

  for (let at = 0; at < words.length; ) {
    const word = words[at]!;
    const before = piece?.words.length ? fold(piece.words.at(-1)!) : '';
    const more = piece && isHalf(words, at) && TIMES.get(words[at + 1]!);
    if (more && piece) {
      piece.quantity = (piece.quantity ?? 1) + more * (piece.per ?? 1);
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
    if ((word === 'non' && !NOT_A.test(words[at + 1] ?? '')) || word === 'enfin') {
      piece = link = undefined;
      instead ??= word === 'non' ? 'non' : 'enfin';
      at++;
      continue;
    }
    if ((word === 'pas' && OF.has(words[at + 1] ?? '')) || (word === 'sans' && !before && piece?.quantity == null)) {
      start({ none: true });
      at += word === 'pas' ? 2 : 1;
      continue;
    }
    if (/^seule?s?$/.test(word) && piece && !before) {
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
      if (words[next] === 'de' && OF.has(words[unitAt(words, next + 1, true)?.next ?? -1] ?? '')) next++; // « trois quarts de litre de lait »
      const measure = unitAt(words, next, true);
      const weighed = measure && WEIGHTS.has(words[measure.next - 1]!);
      if (measure) [value, next] = [value * measure.times, measure.next];
      const rest = weighed && restAt(words, measure, !!before && !OF.has(before));
      if (rest) [value, next] = [value + rest.value, rest.next];
      const again = weighed && isTimes(words[next]) ? numberAt(words, next + 1) : null; // « 100 g x 2 »
      if (again) [value, next] = [value * again.value, again.next];
      const per = weighed ? measure.times : 1;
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
          piece.per = per;
          at = next;
          if (!last) piece = undefined;
          continue;
        }
      }
      // « deux tartines », sans rien derrière : le mot est l'aliment, pas sa mesure.
      const alone = measure && !weighed && last && !isHalf(words, next);
      start({ quantity: alone ? number.value : value, per, some: SOME.has(word), unit: alone ? null : (measure?.unit ?? null) });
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
    if (/^tartines?$/.test(word) && before && !LINKING.has(before) && !SIZES.has(before)) piece = undefined; // « café tartine beurrée »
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
  let from = 0; // la première ligne de l'aliment d'avant
  for (const piece of pieces) {
    if (piece.none) continue;
    const name = nameOf(piece.words).replace(/^menus? (?=\p{L})/iu, '');
    const first = found[from];
    if (piece.instead && first && (piece.instead === 'non' || !name || roots(name)[0] === roots(heardOf(first))[0])) {
      if (!name) {
        // « deux pommes, non, trois »
        if (piece.quantity !== null) [first.quantity, first.unit] = [roundTo(piece.quantity, 2), piece.unit ?? first.unit];
        continue;
      }
      if (isBare(piece)) [piece.quantity, piece.unit] = [first.quantity, first.unit];
      found.splice(from);
    }
    if (!name) continue;
    const last = found.at(-1);
    const whole = last && `${heardOf(last)} ${piece.link} ${name}`;
    // « saucisse et lentilles » : un plat de la base, si rien ne pèse le second à part.
    if (whole && previous && /^(et|avec)$/i.test(piece.link ?? '') && isBare(piece) && !ARTICLES.has(fold(piece.words[0]!)) && known(whole) === 3) {
      found[found.length - 1] = { name: whole, quantity: last.quantity, unit: last.unit };
      continue;
    }
    let quantity = piece.quantity === null ? null : roundTo(piece.quantity, 2);
    const weight = piece.some && !piece.unit && pieceOf(name);
    if (weight && quantity) quantity = Math.max(quantity, Math.round(HANDFUL / weight.amount));
    const slices = toasts(name, piece, known);
    const [main, ...others] = slices ?? apart(sized(name, known), known);
    from = found.length;
    found.push({ ...lookUp(main!, known), quantity: quantity ?? (slices && 1), unit: piece.unit ?? (slices && 'tranche') });
    for (const other of others) found.push({ ...lookUp(other, known), quantity: null, unit: null });
    previous = piece;
  }
  return found;
}

/** « quelques cacahuètes », en g. */
const HANDFUL = 15;
const heardOf = ({ name, heard }: Pick<Said, 'name' | 'heard'>) => heard ?? name;

/** Ce qu'il faut chercher : le nom que la table en donne, sinon le début du nom que la base connaît, sinon rien. */
function lookUp(name: string, known: Known): Omit<Said, 'quantity' | 'unit'> {
  const term = spokenAs(name) ?? (known(name) < 2 ? brandAs(name) : undefined);
  if (term === '?' && known(name) < 2) return { name, missing: true };
  if (term && term !== '?' && known(term)) return term === name ? { name } : { name: term, heard: name };
  if (known(name)) return { name };
  const bare = name.replace(CUTS, '');
  if (bare !== name && known(bare)) return { ...lookUp(bare, known), heard: name };
  const words = name.split(' ');
  for (let to = words.length - 1; to > 0; to--) {
    if (isJoined(words.slice(0, to), to) || words.slice(0, to).every((word) => SIZES.has(fold(word)))) continue;
    const part = words.slice(0, to).join(' ');
    if (known(part) < 2 && !spokenAs(part)) continue;
    const short = lookUp(part, known);
    return short.missing ? { name, missing: true } : { ...short, heard: name };
  }
  return { name, missing: true };
}

/** « tartines de confiture » : du pain, puis ce qu'il porte. */
function toasts(name: string, { unit }: Piece, known: Known): string[] | null {
  if (!TOASTS.test(name) || unit) return null;
  const rest = name
    .replace(TOASTS, '')
    .replace(TOASTED, '')
    .replace(/^(?:de |d'|au |aux |à la |a la |à l'|avec )(?:la |l')?/iu, '');
  if (!rest) return ['pain'];
  const [first, ...others] = apart(rest.replace(/ (?:beurr|grill|toast)ées?$/iu, ''), known);
  return BREAD.test(fold(first!)) ? [first!, ...others] : ['pain', first!, ...others];
}

/** « petite pomme » se cherche « pomme » ; « petit suisse » garde son nom. */
function sized(name: string, known: Known): string {
  const [size = '', ...rest] = name.split(' ');
  return rest.length && SIZES.has(fold(size)) && !known(name) && known(rest.join(' ')) ? rest.join(' ') : name;
}

/** Ces deux mots tiennent ensemble : « salade de | tomates », « thé à la | menthe », « quatre | fromages ». */
const isJoined = (words: readonly string[], to: number) => {
  const [before, after] = [fold(words[to - 1]!), fold(words[to] ?? '')];
  return LINKING.has(before) || /^(la|le|les)$/.test(before) || isNumber(before) || LINKING.has(after) || /^([dl]'|(rouge|verte?|noire?|jaune|rose|saute)e?s?$)/.test(after);
};

/** « riz poulet haricots verts », dicté d'un trait : coupé seulement si chaque morceau est le début du nom d'un aliment. */
function apart(name: string, known: Known): string[] {
  const words = name.split(' ');
  if (words.length < 2 || words.length > 8 || known(name) || spokenAs(name)) return [name];
  const filled = fold(name).match(FILLED)?.[0].split(' ').length;
  if (filled) return [words.slice(0, filled).join(' '), ...(filled < words.length ? apart(words.slice(filled).join(' '), known) : [])];
  // « pancake au sirop d'érable » : l'aliment, et ce qu'on met dessus.
  const [, base = '', top = ''] = name.match(/^(.+?) (?:aux? |[àa] la |[àa] l')(.+)$/iu) ?? [];
  if (known(base) > 1 && isDose(top) && known(top) > 0) return [base, top];
  const cut = (from: number): string[] | null => {
    if (from === words.length) return [];
    for (let to = words.length; to > from; to--) {
      if (isJoined(words, to)) continue;
      const part = words.slice(from, to).join(' ');
      if (known(part) < (from && !isDose(part) ? 2 : 1) && !spokenAs(part) && !brandAs(part)) continue;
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

/** Une assiette d'un plat en est une part ; un bol, une tranche ou une louche disent un poids. */
const SERVED: readonly (SaidUnit | null)[] = ['part', 'portion', 'assiette', null];

/** Combien de parts d'un plat (A16, « Détailler ») : les parts ou le poids dits, sinon une. `grams` : ce que pèse une part ; null : inconnu. */
export function portionsSaid({ name, heard, quantity, unit }: Said, grams: number | null): number {
  const called = heard ?? name;
  const count = quantity !== null && quantity > 0 ? quantity : 1;
  const weigh = (): number | null => {
    if (unit === 'g' || unit === 'ml') return count;
    if (unit && !SERVED.includes(unit)) return count * (measuredOf(MEASURES[unit].label, called) ?? MEASURES[unit].amount);
    const piece = quantity !== null && unit === null ? pieceOf(called) : undefined;
    return piece && piece.amount < 100 ? count * piece.amount : null; // « trois blinis » ne sont pas trois parts
  };
  const weight = weigh();
  const portions = weight === null ? count : grams ? weight / grams : 1;
  return Math.min(Math.max(portions, PORTIONS.min), PORTIONS.max);
}

/** Ce que la fiche dit de l'aliment, pour peser ce que la phrase tait. */
interface Card {
  basis: Basis;
  units: readonly FoodUnit[];
  group: string | null;
  /** Ce qu'ajouterait le + (A11). */
  usual?: Quantity;
}

/** La quantité habituelle ; à défaut de mesure, une petite dose là où 100 g n'ont pas de sens. */
function usualOf(name: string, { basis, units, group, usual = quantityToAdd(basis, units) }: Card): Quantity {
  const { label } = baseUnit(basis);
  const dose = basis !== 'piece' && usual.unit_label === label && usual.quantity === 100 && doseOf(name, group);
  return dose ? { quantity: dose, unit_label: label, unit_amount: 1 } : usual;
}

/**
 * La quantité à noter. Une mesure de la fiche d'abord, sinon son poids usuel. « assumed » : l'appli a supposé un poids, la
 * relecture le signale (I9).
 */
export function amountOf({ name: term, heard, quantity, unit }: Said, card: Card): { quantity: Quantity; origin: LineOrigin } {
  const name = heard ?? term;
  const { basis, units } = card;
  const measured = (unit_label: string, unit_amount: number, origin: LineOrigin) => ({
    quantity: { quantity: quantity ?? 1, unit_label, unit_amount },
    origin,
  });
  const usual = usualOf(name, card);
  if (quantity === null || !(quantity > 0)) return { quantity: usual, origin: 'assumed' };
  const ordered = units.filter(({ origin }) => origin !== 'package').toSorted((a, b) => a.position - b.position);
  const base = baseUnit(basis).label;
  if (unit === 'g' || unit === 'ml')
    return basis === 'piece' ? { quantity: quantityToAdd('piece', []), origin: 'assumed' } : measured(unit, 1, 'given');
  if (unit) {
    const word = new RegExp(`(^|[^\\p{L}])${fold(MEASURES[unit].label)}`, 'u');
    const own = ordered.find(({ kind }) => kind === KINDS[unit]) ?? ordered.find(({ label }) => word.test(fold(label)));
    if (own) return measured(own.label, own.amount, 'given');
    const { label, amount } = MEASURES[unit];
    return basis === 'piece' ? measured(base, 1, 'assumed') : measured(label, measuredOf(label, name) ?? amount, 'assumed');
  }
  if (basis === 'piece') return measured(base, 1, 'given');
  const own = ordered.find(({ kind }) => kind === 'piece') ?? ordered.find(({ label }) => PARTS[label[0]!]);
  const piece = pieceOf(name);
  // « danette » n'est pas la crème dessert de la fiche : son poids à elle d'abord.
  const other = heard !== undefined && piece && piece.label !== pieceOf(term)?.label;
  if (own && !other) return measured(whole(own).label, whole(own).amount, 'given');
  if (piece) return measured(piece.label, piece.amount, 'assumed');
  // Aucun poids à la pièce : l'habituelle une seule fois. La multiplier ferait de « dix noisettes » un kilo.
  return { quantity: { ...usual, quantity: usual.quantity * Math.min(quantity, 1) }, origin: 'assumed' };
}
