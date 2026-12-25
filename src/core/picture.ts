import { fold } from './search.ts';

/** Où chercher l'image d'un aliment ou d'un plat (A19). Aucune ne passe par le dépôt : les adresses officielles, et rien d'autre. */

/** Un aliment à montrer. */
export interface Pictured {
  name: string;
  /** Son nom chez TheMealDB, quand la recette ou la table des ingrédients le donne : pour un aliment que CUTOUTS ne connaît pas. */
  key?: string | null;
  /** La photo de son emballage. */
  image_url?: string | null;
}

/** La photo détourée d'un ingrédient : 200 × 200, fond transparent. */
export const cutoutAddress = (key: string): string =>
  `https://www.themealdb.com/images/ingredients/${encodeURIComponent(key.trim().replace(/\s+/g, '_'))}-small.png`;

/** La photo d'un plat : 10 Ko dans une liste, 38 Ko sur sa fiche. */
export const dishAddress = (photo: string, size: 'small' | 'medium'): string => `${photo}/${size}`;

/**
 * La face d'un emballage. `ending` : la fin de son adresse, « front_fr.1123 », seule à dire la langue et la version de la photo (P10).
 * Open Food Facts range ses produits par code sur 13 chiffres, coupé 3/3/3/4.
 */
export const packAddress = (code: string, ending: string): string =>
  `https://images.openfoodfacts.org/images/products/${code.padStart(13, '0').replace(/^(...)(...)(...)/, '$1/$2/$3/')}/${ending}.200.jpg`;

/**
 * L'ingrédient de TheMealDB qui montre un aliment, et les mots qui le disent en français. Les clés sont celles de data/ingredients.csv. Au
 * singulier, sans accents ; « noix-coco » : deux mots du nom, articles sautés, qui passent avant un seul. Sous '', ce qui commence comme un
 * aliment sans en être un, et garde son dessin : un doute vaut un dessin.
 */
export const CUTOUTS: Record<string, string> = {
  // Viandes, œufs, poissons
  ...{ chicken: 'poulet', 'chicken breast': 'poulet-filet filet-poulet blanc-poulet escalope-poulet' },
  ...{ 'chicken thighs': 'poulet-cuisse cuisse-poulet', 'chicken wings': 'poulet-aile aile-poulet', turkey: 'dinde', 'turkey mince': 'dinde-hachee' },
  ...{ 'duck legs': 'canard-cuisse confit-canard', 'chicken liver': 'foie-volaille foie-poulet', beef: 'boeuf rosbif' },
  ...{ 'minced beef': 'boeuf-hache steak-hache viande-hachee', 'sirloin steak': 'steak entrecote rumsteck', 'corned beef': 'corned', veal: 'veau' },
  ...{ lamb: 'agneau', 'lamb leg': 'agneau-gigot gigot', 'lamb loin chops': 'agneau-cotelette agneau-cote cotelette-agneau' },
  ...{ 'lamb mince': 'agneau-hache', pork: 'porc', 'pork chops': 'porc-cote cote-porc', 'pork tenderloin': 'porc-mignon mignon-porc' },
  ...{ 'minced pork': 'porc-hache', bacon: 'lardon bacon', ham: 'jambon', 'parma ham': 'jambon-cru jambon-sec jambon-bayonne jambon-parme' },
  ...{ prosciutto: 'prosciutto', 'black pudding': 'boudin-noir', sausages: 'saucisse chipolata', chorizo: 'chorizo', 'frogs legs': 'grenouille' },
  ...{ egg: 'oeuf', 'egg white': 'oeuf-blanc blanc-oeuf', 'egg yolks': 'oeuf-jaune jaune-oeuf', falafel: 'falafel', tofu: 'tofu', tempeh: 'tempeh' },
  ...{ salmon: 'saumon', 'smoked salmon': 'saumon-fume', tuna: 'thon steak-thon', cod: 'cabillaud', 'salt cod': 'morue', mackerel: 'maquereau' },
  ...{ sardines: 'sardine', trout: 'truite', herring: 'hareng', 'anchovy fillet': 'anchois', haddock: 'eglefin', 'smoked haddock': 'haddock' },
  ...{ hake: 'merlu', monkfish: 'lotte baudroie', 'red snapper': 'vivaneau', 'sea bass fillets': 'bar-commun bar-loup' },
  ...{ 'white fish': 'poisson-blanc', prawns: 'crevette gamba', squid: 'calmar calamar encornet', mussels: 'moule', oysters: 'huitre' },
  ...{ clams: 'palourde clam', lobster: 'homard', 'frozen seafood mix': 'fruit-mer' },
  // Fruits, noix
  ...{ apples: 'pomme', pears: 'poire', banana: 'banane', orange: 'orange', lemon: 'citron', lime: 'citron-vert lime' },
  ...{ strawberries: 'fraise', raspberries: 'framboise', blueberries: 'myrtille', blackberries: 'mure', cherry: 'cerise ceriser' },
  ...{ redcurrants: 'groseille', 'frozen mixed berries': 'fruit-rouge', apricot: 'abricot', 'dried apricots': 'abricot-sec', peaches: 'peche' },
  ...{ mango: 'mangue', 'pineapple chunks': 'ananas', grapefruit: 'pamplemousse pomelo', pomegranate: 'grenade' },
  ...{ 'passion fruit pulp': 'fruit-passion', figs: 'figue', 'medjool dates': 'datte', prunes: 'pruneau', raisins: 'raisin-sec' },
  ...{ rhubarb: 'rhubarbe', cranberry: 'canneberge cranberry', avocado: 'avocat', walnuts: 'noix', almonds: 'amande', hazlenuts: 'noisette' },
  ...{ cashews: 'noix-cajou cajou', 'pecan nuts': 'noix-pecan pecan', pistachio: 'pistache', peanuts: 'cacahuete', 'pine nuts': 'pignon' },
  ...{ chestnuts: 'chataigne marron', 'water chestnut': 'chataigne-eau', 'desiccated coconut': 'noix-coco', 'sesame seed': 'sesame' },
  // Légumes
  ...{ tomato: 'tomate', 'cherry tomatoes': 'tomate-cerise', 'sun-dried tomatoes': 'tomate-sechee' },
  ...{ 'chopped tomatoes': 'tomate-pelee tomate-concassee', 'tomato puree': 'tomate-concentre concentre-tomate' },
  ...{ passata: 'tomate-coulis tomate-puree coulis-tomate puree-tomate', carrots: 'carotte', courgettes: 'courgette', aubergine: 'aubergine' },
  ...{ cucumber: 'concombre', 'dill pickles': 'cornichon', broccoli: 'brocoli', spinach: 'epinard' },
  ...{ potatoes: 'pomme-terre patate pomme-dauphine pomme-duchesse pomme-noisette pomme-sautee pomme-vapeur', 'sweet potatoes': 'patate-douce' },
  ...{ fries: 'frite pomme-frite', onion: 'oignon', 'ground onion': 'oignon-poudre', 'red onions': 'oignon-rouge' },
  ...{ 'spring onions': 'oignon-nouveau cebette', shallots: 'echalote', garlic: 'ail', 'garlic powder': 'ail-poudre' },
  ...{ 'wild garlic leaves': 'ail-ours', leek: 'poireau', 'red pepper': 'poivron', 'green pepper': 'poivron-vert', 'yellow pepper': 'poivron-jaune' },
  ...{ chilli: 'piment', 'chilli powder': 'piment-poudre', 'chilli flakes': 'piment-flocon', 'green chilli': 'piment-vert' },
  ...{ jalapeno: 'jalapeno piment-jalapeno', allspice: 'piment-jamaique', mushrooms: 'champignon', 'wood ear mushrooms': 'champignon-noir' },
  ...{ cabbage: 'chou', 'red cabbage': 'chou-rouge', 'savoy cabbage': 'chou-vert', kale: 'chou-kale chou-frise', 'chinese leaf': 'chou-chinois' },
  ...{ 'bok choi': 'chou-pak pak', lettuce: 'laitue salade-verte', rocket: 'roquette', fennel: 'fenouil', 'fennel seeds': 'fenouil-graine' },
  ...{ celery: 'celeri', celeriac: 'celeri-rave', beetroot: 'betterave', radish: 'radis', 'daikon radish': 'radis-blanc daikon', turnips: 'navet' },
  ...{ parsnips: 'panais', swede: 'rutabaga', 'jerusalem artichokes': 'topinambour', 'bamboo shoot': 'bambou', asparagus: 'asperge' },
  ...{ 'white asparagus': 'asperge-blanche', sweetcorn: 'mais', pumpkin: 'potiron citrouille', 'palm hearts': 'coeur-palmier' },
  ...{ 'butternut squash': 'courge-butternut butternut', 'black olives': 'olive', 'green olives': 'olive-verte', peas: 'petit-pois' },
  ...{ 'snow peas': 'pois-gourmand pois-mange', chickpeas: 'pois-chiche', 'yellow split peas': 'pois-casse', 'green beans': 'haricot-vert' },
  ...{ 'runner beans': 'haricot-plat', 'kidney beans': 'haricot-rouge', 'haricot beans': 'haricot-blanc', 'black beans': 'haricot-noir' },
  ...{ 'black eyed peas': 'haricot-oeil', 'broad beans': 'feve', lentils: 'lentille', 'french lentils': 'lentille-verte', 'soya bean': 'soja' },
  // Céréales, pains
  ...{ rice: 'riz', 'basmati rice': 'riz-basmati', 'jasmine rice': 'riz-thai riz-jasmin', 'brown rice': 'riz-complet', farfalle: 'pasta' },
  ...{ spaghetti: 'spaghetti', macaroni: 'macaroni coquillette', fettuccine: 'fettuccine tagliatelle', 'penne rigate': 'penne', noodles: 'nouille' },
  ...{ 'rice noodles': 'nouille-riz', quinoa: 'quinoa', 'rice vermicelli': 'vermicelle-riz', 'bulgur wheat': 'boulgour' },
  ...{ couscous: 'semoule graine-couscous', cornmeal: 'polenta semoule-mais', 'whole wheat': 'ble', oats: 'avoine flocon-avoine', flour: 'farine' },
  ...{ breadcrumbs: 'chapelure', bread: 'pain', baguette: 'baguette', 'wholegrain bread': 'pain-complet', 'rye bread': 'pain-seigle' },
  ...{ toast: 'pain-grille toast', bun: 'pain-burger', 'pita bread': 'pita pain-pita', 'naan bread': 'naan pain-naan' },
  ...{ 'english muffins': 'muffin-anglais', 'flour tortilla': 'tortilla', 'corn tortillas': 'tortilla-mais', 'puff pastry': 'pate-feuilletee' },
  ...{ 'shortcrust pastry': 'pate-brisee', 'filo pastry': 'pate-filo pate-phyllo', 'toffee popcorn': 'popcorn pop-corn' },
  // Laitages, matières grasses
  ...{ milk: 'lait', 'condensed milk': 'lait-concentre', buttermilk: 'lait-ribot babeurre', 'coconut milk': 'lait-coco creme-coco' },
  ...{ 'almond milk': 'lait-amande boisson-amande', 'soya milk': 'lait-soja boisson-soja', yogurt: 'yaourt' },
  ...{ 'greek yogurt': 'yaourt-grec yaourt-grecque skyr', 'fromage frais': 'fromage-blanc faisselle' },
  ...{ 'cream cheese': 'fromage-frais fromage-tartiner', cream: 'creme', custard: 'creme-anglaise', 'creme fraiche': 'creme-fraiche creme-epaisse' },
  ...{ cheese: 'fromage', 'swiss cheese': 'emmental', gruyere: 'gruyere comte', parmesan: 'parmesan grana' },
  ...{ 'goats cheese': 'chevre fromage-chevre buche-chevre crottin', mozzarella: 'mozzarella', feta: 'feta', brie: 'brie' },
  ...{ 'cheddar cheese': 'cheddar', 'gouda cheese': 'gouda', ricotta: 'ricotta', mascarpone: 'mascarpone', pecorino: 'pecorino', butter: 'beurre' },
  ...{ 'peanut butter': 'beurre-cacahuete', oil: 'huile', 'olive oil': 'huile-olive', 'sunflower oil': 'huile-tournesol' },
  ...{ 'rapeseed oil': 'huile-colza', 'peanut oil': 'huile-arachide', 'sesame seed oil': 'huile-sesame', 'coconut oil': 'huile-coco' },
  // Herbes, épices, condiments
  ...{ basil: 'basilic', parsley: 'persil', mint: 'menthe', chives: 'ciboulette', coriander: 'coriandre', 'coriander seeds': 'coriandre-graine' },
  ...{ 'ground coriander': 'coriandre-moulue', dill: 'aneth', thyme: 'thym', rosemary: 'romarin', sage: 'sauge', 'bay leaf': 'laurier' },
  ...{ oregano: 'origan', 'tarragon leaves': 'estragon', ginger: 'gingembre', 'ground ginger': 'gingembre-poudre gingembre-moulu' },
  ...{ cinnamon: 'cannelle', turmeric: 'curcuma', paprika: 'paprika', cumin: 'cumin', nutmeg: 'noix-muscade muscade', saffron: 'safran' },
  ...{ vanilla: 'vanille', cloves: 'clou-girofle', 'curry powder': 'curry-poudre', 'black pepper': 'poivre', salt: 'sel' },
  ...{ 'cayenne pepper': 'poivre-cayenne', 'celery salt': 'sel-celeri', capers: 'capre', mustard: 'moutarde', mayonnaise: 'mayonnaise' },
  ...{ 'tomato ketchup': 'ketchup', 'soy sauce': 'sauce-soja', 'tomato sauce': 'sauce-tomate', 'barbeque sauce': 'sauce-barbecue' },
  ...{ 'vinaigrette dressing': 'vinaigrette sauce-vinaigrette', hummus: 'houmous', tahini: 'tahin', vinegar: 'vinaigre' },
  ...{ 'balsamic vinegar': 'vinaigre-balsamique', yeast: 'levure-boulanger', 'baking powder': 'levure-chimique' },
  // Sucré, boissons
  ...{ 'dark chocolate': 'chocolat', 'milk chocolate': 'chocolat-lait', 'white chocolate': 'chocolat-blanc', cocoa: 'cacao', honey: 'miel' },
  ...{ sugar: 'sucre', 'brown sugar': 'sucre-roux sucre-brun cassonade', 'maple syrup': 'sirop-erable', caramel: 'caramel' },
  ...{ 'dulce de leche': 'confiture-lait', jam: 'confiture', 'raspberry jam': 'confiture-framboise', 'apricot jam': 'confiture-abricot' },
  ...{ marzipan: 'pate-amande', 'ice cream': 'glace creme-glacee', 'miniature marshmallows': 'guimauve', 'turkish delight': 'loukoum' },
  ...{ 'meringue nests': 'meringue', water: 'eau', 'orange juice': 'jus-orange', 'pineapple juice': 'jus-ananas', 'red wine': 'vin-rouge' },
  ...{ 'white wine': 'vin-blanc', beer: 'biere', cider: 'cidre' },
  '': `poulet-curry poulet-basquaise boeuf-bourguignon boeuf-carotte porc-caramel veau-pied veau-tete steak-vegetal steak-soja viande-vegetale
    viande-chevre jambon-croute jambon-persille pave-poivre saucisse-vegetale saucisse-seche oeuf-jambon oeuf-lait oeuf-neige oeuf-lompe oeuf-saumon
    oeuf-truite oeuf-cabillaud saumon-farci saumon-sauce thon-catalane pomme-cannelle pomme-cajou pomme-liane pomme-eau poire-belle peche-melba
    cerise-acerola cerise-confite cerise-sechee groseille-maquereau figue-barbarie datte-desert abricot-pays noix-macadamia noix-bresil noix-saint
    noix-veau marron-glace citron-givre orange-givree cacahuete-enrobee cacahuete-caramelisee tomate-farcie chou-fleur chou-bruxelles chou-rave
    chou-romanesco chou-creme chou-farci chou-dur haricot-flageolet salade-cesar laitue-mer brocoli-chinois radis-noir champignon-truffe
    celeri-remoulade soja-sauce riz-lait riz-cantonais riz-souffle riz-rouge riz-sauvage semoule-lait pasta-sauce pasta-bolognaise pasta-carbonara
    pasta-fraiche pasta-fruit nouille-crevette pain-epice pain-chocolat pain-raisin pain-lait pain-perdu pain-bagnat pain-bagel pain-azyme
    pain-brioche pain-panini pain-viande toast-canape tortilla-espagnole tortilla-chips ble-souffle lait-poule lait-gelifie lait-empresure creme-oeuf
    creme-brulee creme-caramel creme-chantilly creme-camembert creme-cassis creme-marron creme-pruneau creme-dessert creme-patissiere creme-mais
    creme-tartre creme-chocolat creme-vanille fromage-tete fromage-pate fromage-bleu fromage-brebis fromage-fondu fromage-lactoserum fromage-pane
    fromage-effilocher fromage-type fromage-tartiflette beurre-amande beurre-cacao beurre-karite huile-beurre chocolat-chaud miel-pop caramel-beurre
    glace-eau jus-multifruit eau-coco eau-vie eau-fleur eau-rose`,
};

const singular = (word: string) => (word.length >= 4 && /[sx]$/.test(word) ? word.slice(0, -1) : word);
const BY_WORD = new Map(
  Object.entries(CUTOUTS).flatMap(([key, words]) => words.split(/\s+/).map((word) => [word.split('-').map(singular).join('-'), key] as const)),
);
/** Le morceau, en tête d'un nom : un blanc de poulet est du poulet. */
const CUTS = new Set(`blanc jaune filet mignon escalope cuisse haut aile pilon aiguillette emince lamelle pave dos darne tranche morceau cote cotelette
  epaule roti gousse cerneau zeste viande`.split(/\s+/));

/**
 * Le même ingrédient chez TheMealDB, d'après les mots du nom, comme les dessins (A15) ; null : aucun. Seul compte ce qui le commence, et ce qui
 * précise ce début : une tarte aux pommes n'est pas une pomme.
 */
export function cutoutOf(name: string): string | null {
  // Sans accents, un pâté et une pâte seraient des pâtes.
  const text = fold(name.normalize('NFC').replace(/pâtés?(?!\p{L})/giu, 'terrine').replace(/pâtes(?!\p{L})/giu, 'pasta'));
  const words = (text.match(/[a-z]{3,}/g) ?? []).map(singular);
  for (const [i, first] of words.entries()) {
    const pair = words.slice(i + 1).find((word) => BY_WORD.has(`${first}-${word}`));
    const found = BY_WORD.get(pair ? `${first}-${pair}` : first);
    if (found !== undefined || !CUTS.has(first)) return found || null;
  }
  return null;
}

/**
 * Les adresses à essayer, dans l'ordre d'A19. Vide, ou toutes en échec : le dessin. Le nom d'abord : le même aliment a la même image dans une
 * recette, au frigo et au journal, que la bibliothèque soit ouverte ou non. `key` sert à ce que la table de mots ne connaît pas.
 */
export function picturesOf({ name, key, image_url }: Pictured): string[] {
  const cutout = cutoutOf(name) ?? key;
  return [...(image_url ? [image_url] : []), ...(cutout ? [cutoutAddress(cutout)] : [])];
}
