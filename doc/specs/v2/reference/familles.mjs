// La famille d'un aliment, pour l'analyse (S17) et les catégories de recettes (R15). À porter en TypeScript dans src/core/.
// Contrôle : node familles.mjs <dossier des XML Ciqual>
//
// vegetable, fruit, juice, legume, nut, whole_grain, refined_grain, potato · fish, poultry, red_meat, cold_cuts, egg, dairy, cheese, plant_protein
// olive_oil, other_fat · sweet, soft_drink, alcohol, drink · dish : un plat pas détaillé ; other : sauces, condiments, herbes, aliments infantiles

/** Sous-groupe Ciqual (alim_ssgrp_code), ou sous-sous-groupe (alim_ssssgrp_code) quand il précise ; le plus long l'emporte. */
const CIQUAL = {
  '01': 'dish', '0201': 'vegetable', '0202': 'potato', '0203': 'legume', '0204': 'fruit', '0205': 'nut',
  '0301': 'refined_grain', '0302': 'refined_grain', '0303': 'other', '0304': 'refined_grain', '0305': 'refined_grain',
  '0401': 'red_meat', '040103': 'poultry', '040104': 'poultry', '0402': 'red_meat', '040203': 'poultry', '040204': 'poultry',
  '0403': 'cold_cuts', '040307': 'dish', '040309': 'plant_protein', '0404': 'red_meat', '0405': 'fish', '0406': 'fish', '0407': 'fish', '0408': 'fish', '0409': 'fish', '0410': 'egg', '0411': 'plant_protein',
  '0501': 'dairy', '0502': 'dairy', '050203': 'sweet', '050204': 'sweet', '050205': 'plant_protein', '0503': 'cheese', '050306': 'plant_protein', '0504': 'other_fat',
  '0601': 'drink', '0602': 'soft_drink', '060201': 'juice', '060205': 'plant_protein', '060206': 'drink', '0603': 'alcohol',
  '07': 'sweet', '0707': 'refined_grain', '08': 'sweet', '0901': 'other_fat', '0902': 'other_fat', '0903': 'other_fat', '0904': 'other_fat', '0905': 'other_fat',
  '10': 'other', '1009': 'plant_protein', '1010': 'plant_protein', '11': 'other', '00': 'other',
};
/** Le nom corrige le groupe : ce que Ciqual ne sépare pas. */
const COMPLET = /\b(complete?s?|integrale?s?|semi-complete?s?|avoine|quinoa|sarrasin|boulgour|millet|orge|seigle|epeautre|petit epeautre|muesli|sorgho|amarante|t ?110|t ?150)\b/;
const VOLAILLE = /\b(canard|oie|lapin|pintade|caille|poule|poulet|dinde|volaille|pigeon|chapon|coq|autruche)\b/;
const plat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function famille(sousGroupe, precis, nom) {
  const code = precis && precis !== '000000' ? precis : sousGroupe;
  let f = 'other';
  for (let n = 2; n <= code.length; n += 2) f = CIQUAL[code.slice(0, n)] ?? f;
  const n = plat(nom);
  if (f === 'refined_grain' && COMPLET.test(n)) return 'whole_grain';
  if (f === 'red_meat' && VOLAILLE.test(n)) return 'poultry';
  if (f === 'other_fat' && /^huile d'olive/.test(n)) return 'olive_oil';
  return f;
}

/** Un produit : le plus précis de ses food_groups_tags. Même liste dans l'export et dans l'API. */
export const OFF = {
  'en:vegetables': 'vegetable', 'en:fruits': 'fruit', 'en:dried-fruits': 'fruit', 'en:fruit-juices': 'juice', 'en:legumes': 'legume', 'en:nuts': 'nut', 'en:nut-butter': 'nut', 'en:salted-nuts': 'nut', 'en:unsalted-nuts': 'nut', 'en:potatoes': 'potato',
  'en:whole-grain-bread': 'whole_grain', 'en:whole-grain-soft-bread': 'whole_grain', 'en:other-whole-grain-cereals': 'whole_grain', 'en:whole-grain-pasta': 'whole_grain', 'en:whole-grain-rice': 'whole_grain',
  'en:bread': 'refined_grain', 'en:cereals': 'refined_grain', 'en:breakfast-cereals': 'refined_grain',
  'en:fish-and-seafood': 'fish', 'en:poultry': 'poultry', 'en:meat': 'red_meat', 'en:meat-other-than-poultry': 'red_meat', 'en:offals': 'red_meat', 'en:processed-meat': 'cold_cuts', 'en:eggs': 'egg',
  'en:milk-and-yogurt': 'dairy', 'en:fresh-cheese': 'dairy', 'en:cheese': 'cheese', 'en:processed-cheese': 'cheese', 'en:plant-based-milk-substitutes': 'plant_protein',
  'en:fats': 'other_fat', 'en:dairy-desserts': 'sweet', 'en:ice-cream': 'sweet', 'en:sugary-snacks': 'sweet', 'en:sweetened-beverages': 'soft_drink', 'en:artificially-sweetened-beverages': 'soft_drink', 'en:fruit-nectars': 'soft_drink',
  'en:unsweetened-beverages': 'drink', 'en:waters-and-flavored-waters': 'drink', 'en:teas-and-herbal-teas-and-coffees': 'drink', 'en:alcoholic-beverages': 'alcohol',
  'en:composite-foods': 'dish', 'en:soups': 'dish', 'en:fresh-soups': 'dish', 'en:dehydrated-soups': 'dish',
};
/** Les tags vont du plus large au plus précis. */
export const familleProduit = (tags, nom = '') => {
  const f = [...(tags ?? [])].reverse().map((t) => OFF[t]).find(Boolean) ?? null;
  return f === 'other_fat' && /huile d'olive/.test(plat(nom)) ? 'olive_oil' : f;
};

if (process.argv[1]?.endsWith('familles.mjs')) {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dossier = process.argv[2] ?? '.cache/ciqual';
  const xml = readFileSync(`${dossier}/${readdirSync(dossier).find((f) => /^alim_2025/.test(f))}`, 'utf8').replaceAll('&apos;', "'");
  const lu = (b, k) => new RegExp(`<${k}>\\s*([^<]*?)\\s*</${k}>`).exec(b)?.[1] ?? '';
  const par = {};
  for (const [, b] of xml.matchAll(/<ALIM>([^]*?)<\/ALIM>/g)) (par[famille(lu(b, 'alim_ssgrp_code'), lu(b, 'alim_ssssgrp_code'), lu(b, 'alim_nom_fr'))] ??= []).push(lu(b, 'alim_nom_fr'));
  for (const [f, noms] of Object.entries(par).sort((a, b) => b[1].length - a[1].length)) console.log(`${String(noms.length).padStart(5)} ${f.padEnd(14)} ${noms.filter((_, i) => i % Math.ceil(noms.length / 5) === 0).map((n) => n.slice(0, 34)).join(' ; ')}`);
}
