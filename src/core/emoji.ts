import { fold } from './search.ts';

/** Un dessin par aliment courant. Le premier mot reconnu du nom l'emporte ; au singulier, sans accents. */
const DRAWINGS: Record<string, string> = {
  '🥚': 'oeuf omelette', '🍳': 'plat brouille', '🍚': 'riz risotto semoule quinoa boulgour taboule',
  '🍝': 'pate spaghetti coquillette penne tagliatelle macaroni lasagne ravioli gnocchi nouille', '🍞': 'pain mie toast biscotte',
  '🥖': 'baguette', '🥐': 'croissant viennoiserie brioche', '🥣': 'cereale muesli granola avoine flocon porridge', '🥞': 'crepe pancake gaufre',
  '🍅': 'tomate gazpacho', '🥕': 'carotte', '🥦': 'brocoli chou legume', '🥒': 'concombre courgette cornichon', '🥬': 'salade laitue epinard blette poireau',
  '🌽': 'mais', '🥔': 'pomme-terre patate puree', '🍟': 'frite', '🍠': 'patate-douce', '🧅': 'oignon echalote', '🧄': 'ail', '🍄': 'champignon',
  '🫑': 'poivron', '🍆': 'aubergine ratatouille', '🥑': 'avocat guacamole', '🫒': 'olive', '🫛': 'pois petit-pois haricot flageolet',
  '🫘': 'lentille chiche feve soja houmous', '🍎': 'pomme compote', '🍐': 'poire', '🍌': 'banane', '🍊': 'orange clementine mandarine pamplemousse',
  '🍋': 'citron', '🍇': 'raisin', '🍓': 'fraise', '🫐': 'myrtille cassis', '🍒': 'cerise framboise mure', '🍑': 'peche nectarine abricot', '🥝': 'kiwi',
  '🍍': 'ananas', '🥭': 'mangue papaye', '🍉': 'pasteque', '🍈': 'melon', '🥥': 'coco', '🌰': 'chataigne marron noisette',
  '🥜': 'amande noix cacahuete pistache cajou', '🍗': 'poulet volaille dinde canard pintade nugget', '🥩': 'boeuf steak viande entrecote veau agneau',
  '🥓': 'lardon bacon jambon porc rillette pate-campagne', '🌭': 'saucisse knack merguez chorizo saucisson', '🐟': 'poisson saumon thon cabillaud colin sardine maquereau truite',
  '🦐': 'crevette surimi crabe', '🦪': 'moule huitre', '🍔': 'burger hamburger', '🍕': 'pizza', '🥪': 'sandwich panini croque', '🌯': 'wrap burrito kebab fajita',
  '🌮': 'taco', '🍣': 'sushi maki', '🍲': 'soupe potage veloute blanquette pot chili cassoulet bourguignon ragout couscous tajine', '🍛': 'curry',
  '🥗': 'crudite', '🥧': 'quiche tarte tourte', '🧀': 'fromage comte emmental camembert brie chevre mozzarella parmesan raclette gruyere',
  '🥛': 'lait yaourt skyr petit-suisse faisselle kefir', '🧈': 'beurre margarine', '🍦': 'glace sorbet', '🍫': 'chocolat cacao nutella nocciolata',
  '🍪': 'biscuit cookie sable prince', '🍰': 'gateau cake eclair genoise moelleux', '🍮': 'flan creme dessert mousse', '🍯': 'miel confiture sirop',
  '🍬': 'bonbon sucre', '🍿': 'popcorn', '🥨': 'chip bretzel', '☕': 'cafe cappuccino', '🍵': 'the infusion tisane', '💧': 'eau cristaline',
  '🧃': 'jus nectar', '🥤': 'soda cola coca limonade', '🍺': 'biere', '🍷': 'vin', '🥂': 'champagne cidre', '🥃': 'whisky rhum',
  '🫗': 'huile vinaigre', '🥫': 'sauce ketchup mayonnaise moutarde pesto', '🥤\u200b': 'smoothie proteine whey',
};
const singular = (word: string) => (word.length >= 4 && /[sx]$/.test(word) ? word.slice(0, -1) : word);
const BY_WORD = new Map(
  Object.entries(DRAWINGS).flatMap(([drawing, words]) =>
    words.split(' ').map((word) => [word.split('-').map(singular).join('-'), drawing.replace('\u200b', '')] as const),
  ),
);

/** Le dessin d'un aliment d'après son nom ; null : aucun mot reconnu. */
export function emojiOf(name: string): string | null {
  const words = (fold(name).match(/[a-z]+/g) ?? []).map(singular);
  for (const [i, word] of words.entries()) {
    // « pomme de terre », « petits pois », « patate douce » : deux mots, avant le premier seul.
    const next = words.slice(i + 1).find((other) => other !== 'de' && other !== 'a');
    const found = BY_WORD.get(`${word}-${next}`) ?? BY_WORD.get(word);
    if (found) return found;
  }
  return null;
}

/** Jusqu'à quatre dessins pour un repas, sans doublon, le plus calorique d'abord. */
export function emojisOf(lines: readonly { name: string; amounts: { kcal: number | null } }[]): string[] {
  const sorted = [...lines].sort((a, b) => (b.amounts.kcal ?? 0) - (a.amounts.kcal ?? 0));
  const found = sorted.flatMap(({ name }) => emojiOf(name) ?? []);
  return [...new Set(found)].slice(0, 4);
}
