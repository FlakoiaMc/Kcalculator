import { fold } from './search.ts';

/**
 * La famille d'un aliment (S17) : ce que comptent l'analyse (S18 à S23) et les catégories de recettes (R15).
 * `dish` : un plat pas détaillé ; `other` : sauces, condiments, herbes, aliments infantiles. Aucune des deux ne compte dans un repère.
 */
export const FAMILIES = [
  'vegetable', 'fruit', 'juice', 'legume', 'nut', 'whole_grain', 'refined_grain', 'potato',
  'fish', 'poultry', 'red_meat', 'cold_cuts', 'egg', 'dairy', 'cheese', 'plant_protein',
  'olive_oil', 'other_fat', 'sweet', 'soft_drink', 'alcohol', 'drink', 'dish', 'other',
] as const;
export type Family = (typeof FAMILIES)[number];

/** Pour choisir celle d'un aliment créé à la main. */
export const FAMILY_LABELS: Readonly<Record<Family, string>> = {
  ...{ vegetable: 'Légume', fruit: 'Fruit', juice: 'Jus', legume: 'Légume sec', nut: 'Fruit à coque' },
  ...{ whole_grain: 'Céréale complète', refined_grain: 'Céréale raffinée', potato: 'Pomme de terre' },
  ...{ fish: 'Poisson', poultry: 'Volaille', red_meat: 'Viande rouge', cold_cuts: 'Charcuterie', egg: 'Œuf' },
  ...{ dairy: 'Laitage', cheese: 'Fromage', plant_protein: 'Protéine végétale' },
  ...{ olive_oil: "Huile d'olive", other_fat: 'Autre matière grasse', sweet: 'Produit sucré' },
  ...{ soft_drink: 'Boisson sucrée', alcohol: 'Alcool', drink: 'Autre boisson', dish: 'Plat', other: 'Autre' },
};

/** Sous-groupe Ciqual, ou sous-sous-groupe quand il précise ; le code le plus long l'emporte. */
const BY_GROUP = new Map(
  Object.entries<Family>({
    ...{ '01': 'dish', '010309': 'plant_protein' },
    ...{ '0201': 'vegetable', '0202': 'potato', '0203': 'legume', '0204': 'fruit', '0205': 'nut' },
    ...{ '0301': 'refined_grain', '0302': 'refined_grain', '0303': 'other', '0304': 'refined_grain', '0305': 'refined_grain' },
    ...{ '0401': 'red_meat', '040103': 'poultry', '040104': 'poultry', '0402': 'red_meat', '040203': 'poultry', '040204': 'poultry' },
    ...{ '0403': 'cold_cuts', '040307': 'dish', '040309': 'plant_protein', '0404': 'red_meat', '0410': 'egg', '0411': 'plant_protein' },
    ...{ '0405': 'fish', '0406': 'fish', '0407': 'fish', '0408': 'fish', '0409': 'fish' },
    ...{ '0501': 'dairy', '0502': 'dairy', '050203': 'sweet', '050204': 'sweet', '050205': 'plant_protein' },
    ...{ '0503': 'cheese', '050306': 'plant_protein', '0504': 'other_fat' },
    ...{ '0601': 'drink', '0602': 'soft_drink', '060201': 'juice', '060205': 'plant_protein', '060206': 'drink', '0603': 'alcohol' },
    ...{ '07': 'sweet', '0707': 'refined_grain', '08': 'sweet' },
    ...{ '0901': 'other_fat', '0902': 'other_fat', '0903': 'other_fat', '0904': 'other_fat', '0905': 'other_fat' },
    ...{ '10': 'other', '1009': 'plant_protein', '1010': 'plant_protein', '11': 'other', '00': 'other' },
  }),
);

/** Une céréale complète, ou qui l'est par nature. */
const WHOLE =
  /\b(complete?s?|integrale?s?|grains entiers|avoine|quinoa|sarrasin|boulgour|mil(let)?|orge|seigle|epeautre|muesli|sorgho|amarante|t ?1[15]0)\b/;
const POULTRY = /\b(canard|oie|lapin|pintade|caille|poule|poulet|dinde|volaille|pigeon|chapon|coq|autruche|viande blanche)\b/;

/** Le nom corrige le groupe : ce que Ciqual ne sépare pas, puis ce qu'il range ailleurs. La première ligne qui répond l'emporte. */
const BY_NAME: readonly (readonly [from: Family, name: RegExp, to: Family])[] = [
  ['refined_grain', WHOLE, 'whole_grain'],
  ['red_meat', /^saucisse/, 'cold_cuts'], // avant la volaille : la même saucisse, sans soja, est rangée en charcuterie
  ['red_meat', POULTRY, 'poultry'],
  ['other_fat', /^huile d'olive/, 'olive_oil'],
  ['dish', /^poisson( blanc)?,? cuit/, 'fish'],
  ['sweet', /^galette de sarrasin/, 'whole_grain'],
  ['soft_drink', /^(cafe|the|chicoree|cacao)\b/, 'drink'],
  ['alcohol', /sans alcool/, 'soft_drink'],
  ['fruit', /^(citron|tamarin)\b/, 'other'], // un assaisonnement
  ['juice', /^jus de (citron|lime)\b/, 'other'],
  ['other', /^lait de coco/, 'other_fat'], // il sert de crème
  ['other', /^(glace|dessert) .*\(aliment moyen\)/, 'sweet'],
  ['plant_protein', /^(guacamole|caviar)/, 'vegetable'],
  ['plant_protein', /^(tzatziki|ktipiti)/, 'dairy'],
];

/** Un aliment Ciqual, d'après `alim_ssgrp_code`, `alim_ssssgrp_code` (« 000000 » : rien de plus précis) et son nom. */
export function familyOfCiqual(subgroup: string, precise: string, name: string): Family {
  const code = precise && precise !== '000000' ? precise : subgroup;
  let family: Family = 'other';
  for (let length = 2; length <= code.length; length += 2) family = BY_GROUP.get(code.slice(0, length)) ?? family;
  const plain = fold(name);
  return BY_NAME.find(([from, words]) => from === family && words.test(plain))?.[2] ?? family;
}

/** Les `food_groups_tags` d'Open Food Facts : la même liste dans l'export et dans l'API. */
const BY_TAG = new Map(
  Object.entries<Family>({
    ...{ 'en:vegetables': 'vegetable', 'en:fruits': 'fruit', 'en:dried-fruits': 'fruit', 'en:fruit-juices': 'juice', 'en:legumes': 'legume' },
    ...{ 'en:nuts': 'nut', 'en:nut-butter': 'nut', 'en:salted-nuts': 'nut', 'en:unsalted-nuts': 'nut', 'en:potatoes': 'potato' },
    ...{ 'en:whole-grain-bread': 'whole_grain', 'en:whole-grain-soft-bread': 'whole_grain', 'en:other-whole-grain-cereals': 'whole_grain' },
    ...{ 'en:whole-grain-pasta': 'whole_grain', 'en:whole-grain-rice': 'whole_grain' },
    ...{ 'en:bread': 'refined_grain', 'en:cereals': 'refined_grain', 'en:breakfast-cereals': 'refined_grain' },
    ...{ 'en:fish-and-seafood': 'fish', 'en:poultry': 'poultry', 'en:meat': 'red_meat', 'en:meat-other-than-poultry': 'red_meat' },
    ...{ 'en:offals': 'red_meat', 'en:processed-meat': 'cold_cuts', 'en:eggs': 'egg' },
    ...{ 'en:milk-and-yogurt': 'dairy', 'en:fresh-cheese': 'dairy', 'en:cheese': 'cheese', 'en:processed-cheese': 'cheese' },
    ...{ 'en:plant-based-milk-substitutes': 'plant_protein', 'en:fats': 'other_fat' },
    ...{ 'en:dairy-desserts': 'sweet', 'en:ice-cream': 'sweet', 'en:sugary-snacks': 'sweet' },
    ...{ 'en:sweetened-beverages': 'soft_drink', 'en:artificially-sweetened-beverages': 'soft_drink', 'en:fruit-nectars': 'soft_drink' },
    ...{ 'en:unsweetened-beverages': 'drink', 'en:waters-and-flavored-waters': 'drink', 'en:teas-and-herbal-teas-and-coffees': 'drink' },
    ...{ 'en:alcoholic-beverages': 'alcohol' },
    ...{ 'en:composite-foods': 'dish', 'en:soups': 'dish', 'en:fresh-soups': 'dish', 'en:dehydrated-soups': 'dish' },
  }),
);

/** Un produit, d'après ses groupes, du plus large au plus précis. null : aucun ne dit sa famille. */
export function familyOfProduct(tags: readonly string[] | null | undefined, name: string): Family | null {
  const family = BY_TAG.get(tags?.findLast((tag) => BY_TAG.has(tag)) ?? '') ?? null;
  return family === 'other_fat' && /huile d'olive/.test(fold(name)) ? 'olive_oil' : family;
}
