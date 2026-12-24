import { fold } from './search.ts';

/**
 * Un dessin par aliment. Au singulier, sans accents ; « pate-tartiner » : deux mots qui se suivent, articles sautés.
 * Le premier mot reconnu du nom l'emporte, et deux mots passent avant un.
 */
const DRAWINGS: Record<string, string> = {
  // Viandes, œufs, poissons
  '🥚': 'oeuf omelette tortilla-espagnole egg',
  '🥩': `boeuf steak viande entrecote veau agneau mouton cheval lapin gibier biche cerf chevreuil sanglier bison kangourou bavette onglet rumsteck
    bifteck foie rognon langue abat kefta carpaccio tartare palette corned-beef beef`,
  '🍗': 'poulet volaille dinde dindonneau canard oie caille pintade chapon coq poule faisan pigeon autruche nugget cordon-bleu chicken',
  '🥓': `lardon lard bacon jambon porc rillette terrine pancetta coppa rosette speck museau fromage-tete mousse-foie mousse-canard petit-sale
    confit-foie ballotine galantine bresaola jambonneau charcuterie`,
  '🌭': `saucisse knack merguez chorizo saucisson salami mortadelle cervela andouille andouillette boudin chipolata hot-dog francfort godiveau
    crepinette diot`,
  '🐟': `poisson saumon thon cabillaud colin sardine sardinelle maquereau truite anchoi hareng merlan merlu lieu loup dorade daurade sole limande
    carrelet plie raie roussette lotte espadon tilapia panga eglefin haddock fletan turbot rouget perche brochet carpe anguille hoki tarama
    caviar pilchard rascasse grenadier empereur morue brandade requin saumonette sebaste mulet barbue marlin congre omble silure bonite flet
    rollmop oeuf-lompe oeuf-cabillaud oeuf-saumon bar-commun bar-cru bar-cuit mahi eperlan cardine bogue dente saint-pierre grondin corb
    capelan saupe chinchard tacaud vivaneau sabre carangue orphie lompe breme sprat coregone merou lingue esturgeon sandre tielle oeuf-lump
    oeuf-truite tuna salmon`,
  '🦐': 'crevette gamba langoustine surimi chip-crevette fruit-mer beignet-crevette', '🦀': 'crabe tourteau araignee',
  '🦞': 'homard langouste ecrevisse', '🦑': 'calmar calamar encornet seiche', '🐙': 'poulpe',
  '🦪': 'moule huitre coquille saint-jacque palourde clam praire bulot bigorneau coque petoncle ormeau', '🐌': 'escargot',
  // Fruits, légumes, graines
  '🍎': 'pomme compote fruit coing puree-fruit salade-fruit cocktail-fruit specialite-fruit dessert-fruit', '🍐': 'poire', '🍌': 'banane',
  '🍊': 'orange clementine mandarine pamplemousse pomelo kumquat', '🍋': 'citron lime yuzu', '🍇': 'raisin', '🍓': 'fraise',
  '🫐': 'myrtille cassi airelle sureau', '🍒': 'cerise framboise mure groseille grenade griotte canneberge cranberry goji',
  '🍑': 'peche nectarine brugnon abricot prune pruneau mirabelle quetsche', '🥝': 'kiwi', '🍍': 'ananas', '🥭': 'mangue papaye goyave mango',
  '🍉': 'pasteque', '🍈': 'melon', '🥥': 'coco lait-coco eau-coco', '🌴': 'datte', '🌰': 'chataigne marron noisette creme-marron hazelnut',
  '🥜': `amande noix cacahuete arachide pistache cajou macadamia pecan pignon beurre-cacahuete puree-amande puree-noisette peanut almond cashew
    peanut-butter`,
  '🌻': 'graine tournesol sesame lin chia', '🍅': 'tomate gazpacho caviar-tomate', '🥕': 'carotte panai', '🥦': 'brocoli chou legume romanesco',
  '🥒': 'concombre courgette cornichon tzatziki pickle',
  '🥬': `laitue epinard blette poireau mache roquette endive chicoree scarole cresson oseille celeri batavia fenouil asperge artichaut salade-verte
    frisee mesclun pissenlit bette pak chayote christophine cardon pourpier bambou salicorne crosne gombo`,
  '🥗': 'salade crudite betterave radi navet rutabaga macedoine taboule salsifi coleslaw coeur-palmier',
  '🎃': 'courge potiron potimarron citrouille giraumon patisson', '🌽': 'mai',
  '🥔': 'pomme-terre patate puree topinambour manioc igname taro tapioca gratin-dauphinois', '🍟': 'frite', '🍠': 'patate-douce',
  '🧅': 'oignon echalote', '🧄': 'ail', '🍄': 'champignon girolle cepe morille pleurote shiitake', '🫑': 'poivron piperade',
  '🍆': 'aubergine ratatouille caponata caviar-aubergine', '🥑': 'avocat guacamole', '🫒': 'olive tapenade capre',
  '🫛': 'poi petit-poi haricot-vert haricot-beurre haricot-plat haricot-mange haricot-mungo',
  '🫘': 'haricot lentille chiche poi-chiche poi-casse feve flageolet soja tofu tempeh seitan houmou lupin legume-sec bean soy',
  '🌿': `persil basilic menthe ciboulette coriandre thym aneth estragon cerfeuil romarin laurier sauge herbe origan algue spiruline nori kombu
    wakame dulse goemon laitue-mer marjolaine sarriette vanille raifort`,
  '🌶️': 'piment paprika epice harissa curcuma cumin cannelle noix-muscade safran girofle cardamome',
  '🧂': 'poivre sel-fin sel-blanc sel-marin sel-mer sel-table sel-gri gros-sel fleur-sel', '🫚': 'gingembre',
  // Céréales, pains
  '🌾': 'farine ble orge seigle epeautre sarrasin millet son germe fecule amidon maizena sorgho levure mil amarante',
  '🍚': 'riz risotto semoule quinoa boulgour rice',
  '🍝': 'pate spaghetti coquillette penne tagliatelle macaroni lasagne ravioli gnocchi cannelloni tortellini fusilli farfalle',
  '🍜': 'nouille vermicelle ramen pho soba udon',
  '🍞': 'pain mie toast biscotte tartine crouton brioche-tranche gressin chapelure bread crispbread wasa krisproll cracotte',
  '🥖': 'baguette ficelle', '🥐': 'croissant viennoiserie brioche pain-chocolat pain-raisin pain-lait pain-brioche pain-viennoi',
  '🥯': 'bagel bretzel', '🫓': 'galette tortilla focaccia fougasse pita naan chapati blini', '🍘': 'galette-riz galette-mai galette-cereale cracker',
  '🥣': 'cereale muesli granola avoine flocon porridge corn-flake petale barre-cerealiere barre-cereale cereal oat miel-pop chocapic nesquik',
  '🥞': 'crepe pancake gaufre',
  // Plats
  '🍲': `soupe potage veloute blanquette pot chili cassoulet bourguignon ragout couscou tajine choucroute potee tripe garbure bouillon minestrone
    chorba bouillabaisse plat meloukhia osso miso soup`,
  '🥘': 'paella poelee gratin hachi parmentier moussaka jambalaya tartiflette aligot wok colombo rougail souffle', '🫕': 'fondue',
  '🧆': 'falafel boulette accra', '🥟': 'nem samoussa raviole gyoza brick empanada bouchee rouleau-printemp quenelle', '🍢': 'brochette yakitori',
  '🍛': 'curry', '🍣': 'sushi maki sashimi', '🍔': 'burger hamburger cheeseburger', '🍕': 'pizza pate-pizza base-pizza', '🌮': 'taco',
  '🥪': 'sandwich panini croque club pan-bagnat', '🌯': 'wrap burrito kebab fajita durum',
  '🥧': `quiche tarte tartelette tourte galette-roi chausson pissaladiere flamiche flammekueche pate-brisee pate-feuilletee pate-sablee feuillete
    friand`,
  // Laitages, matières grasses
  '🧀': `fromage comte emmental emmenthal camembert brie chevre mozzarella parmesan raclette gruyere feta cantal reblochon roquefort beaufort
    nectaire saint-nectaire munster morbier tomme tome gouda edam cheddar mimolette ricotta mascarpone burrata coulommier maroille livarot
    bleu fourme vacherin boursin cancoillotte pecorino abondance laguiole rocamadour crottin epoisse halloumi ossau chaource carre provolone
    creme-camembert buche-chevre langre neufchatel pelardon picodon salers maasdam gorgonzola pont-eveque saint-marcellin saint-felicien
    fontina padano asiago tete-moine gougere buche-sainte sainte-maure cheese philadelphia moret babybel kiri`,
  '🥛': `lait yaourt yogourt skyr petit-suisse fromage-blanc fromage-frai faisselle kefir creme lassi babeurre chantilly boisson-soja
    boisson-amande boisson-avoine boisson-riz boisson-coco boisson-lactee boisson-epeautre milk yoghurt yogurt specialite-laitiere activia`,
  '🍮': `flan dessert mousse creme-dessert creme-anglaise creme-brulee creme-caramel creme-patissiere panna-cotta ile-flottante liegeoi tiramisu`,
  '🧈': 'beurre margarine graisse saindoux matiere-grasse butter', '🫗': 'huile vinaigre oil',
  '🥫': 'sauce ketchup mayonnaise moutarde pesto bechamel vinaigrette tartinade fond fumet court-bouillon coulis',
  // Sucré
  '🍫': `chocolat cacao nutella nocciolata brownie barre pate-tartiner mousse-chocolat creme-chocolat dessert-chocolat boisson-cacaotee
    poudre-cacaotee poudre-chocolat poudre-maltee chocolate cocoa bouchee-chocolat bouchee-bonbon bar-proteine protein-bar dessert-noir kinder
    snicker banania`,
  '🍬': `bonbon sucre pate-fruit pate-amande caramel nougat reglisse guimauve chewing-gum edulcorant dragee marshmallow calisson praline pastille
    fructose`,
  '🍪': `biscuit cookie sable prince speculoo gouter gaufrette langue-chat galette-bretonne petit-beurre macaron boudoir meringue tuile oreo tuc
    napolitain`,
  '🧁': 'muffin cupcake madeleine financier', '🍩': 'beignet donut doughnut churro chichi',
  '🍰': `gateau cake eclair genoise moelleux fondant chou-creme chou-chantilly quatre-quart baba bavaroi millefeuille religieuse opera foret-noire
    buche charlotte cheesecake clafouti far pain-epice pudding crumble patisserie kouign baklava corne-gazelle canele chouquette fraisier
    mille-feuille`,
  '🍯': 'miel confiture marmelade gelee sirop melasse creme-pruneau pollen honey jam syrup',
  '🍦': `glace sorbet esquimau creme-glacee dessert-glace omelette-norvegienne buche-glacee barre-glacee coupe-glacee profiterole citron-givre
    orange-givree`,
  '🍿': 'popcorn pop-corn', '🥨': 'chip tortilla-chip crisp dorito pringle',
  // Boissons
  '💧': 'eau cristaline evian volvic vittel contrex hepar badoit perrier pellegrino water mineralwater salvetat', '🧃': 'jus nectar juice',
  '🥤': `boisson soda cola coca limonade tonic bitter smoothie proteine whey pepsi sprite fanta orangina schweppe citronnade redbull petillant
    milkshake kombucha substitut ice-tea`,
  '☕': 'cafe cappuccino expresso espresso coffee chicoree-cafe chicoree-poudre ricore', '🍵': 'the infusion tisane mate matcha boisson-the tea',
  '🍺': 'biere panache', '🍷': 'vin kir porto marsala muscat vermouth sangria aperitif-vin',
  '🥂': 'champagne cidre cremant prosecco kir-royal mousseux',
  '🥃': 'whisky rhum eau-vie cognac armagnac calvado liqueur pasti gin vodka tequila alcool creme-cassi sake', '🍹': 'cocktail punch mojito',
};
const singular = (word: string) => (word.length >= 4 && /[sx]$/.test(word) ? word.slice(0, -1) : word);
const BY_WORD = new Map(
  Object.entries(DRAWINGS).flatMap(([drawing, words]) =>
    words.split(/\s+/).map((word) => [word.split('-').map(singular).join('-'), drawing] as const),
  ),
);
/** Ce qui dit la préparation, et non l'aliment : « cuit à l'eau », « au sirop », « sans sucres ajoutés », « lieu de pêche ». */
const ASIDE = /\ba l['’](?:eau|huile|etouffee)\b|\bau (?:sirop|vinaigre|naturel)\b|\ben (?:sauce|saumure|gelee)\b|\bsans \w+(?: ajoutes?)?|\blieu de peche\b/g;
/** Sautés entre deux mots : « chou à la crème », « beurre bio de cacahuète ». */
const LINKS = new Set(['a', 'au', 'aux', 'bio', 'd', 'de', 'des', 'du', 'en', 'et', 'l', 'la', 'le', 'les']);

/** Le dessin d'un aliment d'après son nom ; null : aucun mot reconnu. */
export function emojiOf(name: string): string | null {
  // Sans accents, un pâté serait une pâte.
  const text = fold(name.normalize('NFC').replace(/pâtés?(?!\p{L})/giu, 'terrine')).replace(ASIDE, ' ');
  const words = (text.match(/[a-z]+/g) ?? []).map(singular);
  for (const [i, word] of words.entries()) {
    const next = words.slice(i + 1).find((other) => !LINKS.has(other));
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
