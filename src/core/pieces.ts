/**
 * Des poids usuels, quand la fiche n'en donne pas (A16) : une pièce, partie comestible, une mesure trompeuse, une petite dose.
 * Tout ce qui vient d'ici est « supposé ». Le nom le plus long l'emporte : « noix de cajou » avant « noix ».
 */
import { fold } from './search.ts';

/** Une ligne par famille : « nom poids, nom poids », en g ou ml. Le nom sert aussi de mesure à l'écran, « 10 × noisette ». */
const PIECES = `
  œuf 50, œuf de caille 10, blanc d'œuf 33, jaune d'œuf 17
  amande 1.2, noisette 1, noix 5, cerneau 3, noix de cajou 1.6, noix de pécan 3, noix de macadamia 2.5, noix du brésil 4
  noix de saint-jacques 25, noix de coco 400, cajou 1.6, pistache 0.7, cacahuète 0.8, pignon 0.2, châtaigne 10, marron 10
  olive 4, cornichon 8, câpre 0.5
  fraise 12, framboise 4, cerise 7, mûre 4, myrtille 1, groseille 0.5, raisin 5, grain de raisin 5, raisin sec 0.5, litchi 12
  abricot 40, abricot sec 8, prune 30, mirabelle 10, quetsche 25, pruneau 8, datte 8, figue 40, figue sèche 15
  clémentine 70, mandarine 70, kiwi 75, pêche 130, nectarine 130, brugnon 130, pomme 150, poire 150, coing 200, banane 120
  orange 150, citron 80, citron vert 50, pamplemousse 250, pomelo 250, mangue 200, ananas 800, melon 500, pastèque 2500
  grenade 150, fruit de la passion 20, papaye 300, kaki 150, avocat 150
  tomate 120, tomate cerise 12, tomate séchée 5, carotte 80, courgette 200, aubergine 250, concombre 400, poivron 150
  pomme de terre 100, pomme dauphine 12, pomme noisette 8, patate 100, patate douce 200, oignon 100, échalote 25, oignon rouge 100
  champignon 15, radis 8, endive 120, artichaut 120, poireau 150, navet 100, betterave 120, panais 120, fenouil 200, asperge 20
  chou-fleur 600, brocoli 350, laitue 250, chou de bruxelles 15, haricot vert 5, cœur de palmier 30, épi de maïs 150, maïs 150
  frite 6, potato 15, chips 2, piment 5
  crevette 10, gamba 20, langoustine 20, huître 10, moule 5, bulot 10, escargot 6, sardine 25, anchois 4, bâtonnet de surimi 16, surimi 16
  poisson pané 30, bâtonnet de poisson 30, calamar 15, hareng 80, maquereau 120
  sushi 30, maki 20, california 25, sashimi 15, gyoza 20, ravioli 6, raviole 2, nem 60, samoussa 50, rouleau de printemps 100
  accra 15, falafel 20, beignet 60, croquette 25, tapas 25, toast 25, blini 15, gnocchi 5, quenelle 60, boulette 25, brochette 100
  nugget 18, merguez 50, chipolata 50, saucisse 60, saucisse cocktail 8, saucisse de strasbourg 35, knacki 35, saucisse de toulouse 120
  boudin 100, andouillette 150, steak 125, steak haché 100, escalope 130, blanc de poulet 120, filet de poulet 120, aiguillette 40
  cordon bleu 100, paupiette 130, côtelette 80, côte de porc 130, côte d'agneau 60, cuisse de poulet 130, pilon 60, aile de poulet 35
  magret 300, entrecôte 200, bavette 130, pavé de boeuf 130, pavé de rumsteck 130, filet de poisson 120, œuf mimosa 60, lardon 1.5
  hamburger 220, burger 220, cheeseburger 150, big mac 220, sandwich 200, panini 220, wrap 200, croque-monsieur 150, croque-madame 200
  kebab 350, tacos 350, fajita 150, burrito 300, hot-dog 150, pizza 350, quiche 150, tarte 120, tartelette 100, bagel 90, pita 60
  tortilla 45, naan 90, cake 60, soufflé 120, friand 120, feuilleté 100, bouchée à la reine 150, galette 120, tomate farcie 200
  pain 60, petit pain 50, pain au lait 35, pain aux raisins 100, pain au chocolat 70, pain d'épices 25, baguette 250, brioche 45
  chocolatine 70, croissant 60, croissant aux amandes 90, chausson aux pommes 90, biscotte 10, cracotte 6, crouton 1, galette de riz 8
  biscuit 8, gâteau 80, gâteau sec 8, petit beurre 8, petit gâteau 8, spéculoos 8, cookie 20, sablé 12, oreo 11, granola 13, prince 20
  madeleine 25, financier 25, macaron 15, chouquette 10, meringue 15, crêpe 50, gaufre 50, pancake 40, donut 60, muffin 80, cupcake 80
  brownie 50, éclair 80, chou à la crème 70, profiterole 40, religieuse 100, mille-feuille 100, paris-brest 100, cannelé 60, churro 20
  palet breton 15, langue de chat 5, cigarette russe 5, barre 25, barre de céréales 25, barre chocolatée 45, flan 100, tiramisu 100
  carré de chocolat 5, chocolat 10, chocolat chaud 250, bonbon 5, chewing-gum 2, caramel 7, pâte de fruits 12, guimauve 5
  chamallow 5, truffe 12, sucette 12, nougat 10, glace 60, esquimau 60, cornet 70, sorbet 60, sucre 6, morceau de sucre 6
  yaourt 125, yaourt à boire 180, petit-suisse 60, crème dessert 125, crème brûlée 100, compote 100, mousse au chocolat 60
  île flottante 100, fromage blanc 100, faisselle 100, skyr 140, riz au lait 115, semoule au lait 115, liégeois 100, panna cotta 100
  babybel 20, kiri 18, vache qui rit 17, apéricube 5, camembert 250, crottin 60, mozzarella 125, burrata 125
  café 100, expresso 40, espresso 40, café crème 150, café au lait 200, cappuccino 180, latte 250, noisette café 50, thé 200, tisane 200, infusion 200
  bière 250, vin 125, vin rouge 125, vin blanc 125, vin rosé 125, champagne 120, cidre 200, kir 120, pastis 25, whisky 40, rhum 40
  cocktail 200, mojito 200, coca 330, soda 330, limonade 250, orangina 330, ice tea 330, jus 200, sirop 200, smoothie 250
  milkshake 300, soupe 250, potage 250, velouté 250
  danette 125, activia 125, actimel 100, magnum 80, twix 50, mars 50, snickers 50, bounty 57, kit kat 42, kitkat 42, lion 42, kinder bueno 43, m&m's 45
  petit écolier 12, fraise tagada 5, poke bowl 400, falafel pita 250, pita falafel 250, boîte de thon 110, boîte de sardines 95
  noix de saint-jacques poêlée 25, pain de mie jambon 150, galette complète 200, crème au chocolat 125, raclette 150, café latte 250
  gin 40, vodka 40, cognac 40, tequila 40, tonic 150, fanta 330, sprite 330, spritz 200
`;

/** Les plats qu'on se sert sans dire combien : une assiette, jamais 100 g. Les autres plats du groupe 01 en font ${PLATE}. */
const PLATE = 300;
const PLATES = `
  carbonara 300, pâtes à la carbonara 300, pâtes à la bolognaise 300, lasagnes 300, hachis parmentier 300, parmentier 300, moussaka 300
  choucroute 400, pot-au-feu 350, boeuf bourguignon 200, bourguignon 200, blanquette 300, cassoulet 300, couscous 400, paella 350, tajine 350
  tartiflette 300, risotto 300, chili con carne 300, pad thaï 350, bo bun 400, ramen 500, moules marinières 250
  salade césar 300, salade niçoise 300, salade composée 300, salade de pâtes 250, salade de riz 250, taboulé 200, gratin dauphinois 200
  gratin 250, ratatouille 200, purée 200, tartare de boeuf 180, steak tartare 180, omelette 150, épinards à la crème 200
`;

/** La mesure d'abord : une tranche de saucisson n'a pas le poids d'une tranche de pain. */
const MEASURED = `
  tranche saucisson 8, tranche chorizo 5, tranche salami 8, tranche rosette 8, tranche coppa 8, tranche bacon 15, tranche lard 15
  tranche jambon cru 15, tranche jambon sec 15, tranche jambon de bayonne 15, tranche jambon de parme 15, tranche saumon fumé 35
  tranche concombre 7, tranche citron 8, tranche tomate 15, tranche oignon 10, tranche carotte 3, tranche courgette 8, tranche radis 1
  tranche melon 100, tranche pastèque 200, tranche ananas 80, tranche gâteau 60, tranche rôti 50, tranche gigot 50, tranche foie gras 40
  bol céréales 40, bol muesli 60, bol granola 60, bol corn flakes 30, bol flocons d'avoine 40, bol avoine 40, bol salade 60, bol chips 40
  bol pop-corn 15, bol fraises 150, bol framboises 120, bol cerises 150, bol riz 200, bol pâtes 200, bol olives 100, bol cacahuètes 100
  assiette salade 100, assiette salade verte 60, assiette crudités 150, assiette charcuterie 100, assiette fromage 80, assiette frites 200
  part fromage 40, part gâteau 100, part tarte 120, part brie 40, part camembert 40, part cake 60, part brownie 50, part flan 120
  part lasagnes 300, part hachis parmentier 300, part parmentier 300, part moussaka 300, part tartiflette 300, part gratin 250, part paella 300
  part couscous 350, part choucroute 400, portion lasagnes 300, portion pâtes 200, portion couscous 350, portion paella 300
  portion fromage 30, portion beurre 10, portion ketchup 10, portion frites 120, portion mayonnaise 15
  morceau fromage 30, morceau sucre 6, morceau chocolat 10, morceau pain 30, morceau gâteau 60, morceau beurre 10
  poignée salade 20, poignée épinards 20, poignée chips 20, poignée framboises 40, poignée cerises 60, poignée frites 50
  verre vin 125, verre rosé 125, verre champagne 120, verre whisky 40, verre rhum 40, verre bière 250, tasse café 100, tasse expresso 40
  bouteille vin 750, bouteille champagne 750, bouteille bière 330, bouteille lait 1000, bouteille cidre 750
  cuillère à soupe farine 10, cuillère à soupe sucre 12, cuillère à soupe cacao 7, cuillère à soupe fromage râpé 7
  cuillère à soupe flocons d'avoine 8, cuillère à soupe avoine 8, cuillère à soupe parmesan 7, cuillère à soupe graines 10
  cuillère à soupe riz 25, cuillère à soupe pâtes 25, cuillère à soupe miel 20, cuillère à soupe confiture 20
  cuillère à café sucre 4, cuillère à café farine 3, cuillère à café cacao 3, cuillère à café miel 7, cuillère à café confiture 7
`;

/** Ce qu'on en met quand on n'en dit rien : jamais 100 g. */
const DOSES = `
  sel 1, fleur de sel 1, gros sel 1, poivre 1, épices 1, cannelle 1, cumin 1, paprika 1, curry 2, curcuma 1, muscade 1, piment 1, vanille 1
  herbes 1, herbes de provence 1, thym 1, romarin 1, laurier 1, origan 1, persil 2, basilic 2, coriandre 2, ciboulette 2, menthe 2, aneth 2
  ail 5, gingembre 3, levure 5, bicarbonate 1, vinaigre 10, moutarde 10, cornichon 16, citron 10, jus de citron 10, câpres 5
  sucre 10, miel 10, confiture 10, gelée 10, sirop 15, sirop d'érable 15, vinaigrette 15, cassonade 10, édulcorant 1, stévia 1, cacao 5
  beurre 10, margarine 10, huile 10, graisse 10, saindoux 10, crème fraîche 20, crème liquide 20, crème 20, crème entière 20, chantilly 15
  pâte à tartiner 15, nutella 15, beurre de cacahuète 15, purée d'amande 15, tahin 15, chocolat 20, bonbons 20
  fromage 30, fromage râpé 20, gruyère râpé 20, emmental râpé 20, parmesan 10, comté 30, emmental 30, gruyère 30, camembert 30, brie 30
  roquefort 30, chèvre 30, feta 30, reblochon 30, raclette 100, saucisson 30, chorizo 30, lardons 40, olives 20
  noix 30, noix de cajou 30, noix de pécan 30, noisettes 30, amandes 30, cacahuètes 30, pistaches 30, graines 10, graines de chia 10
  fruits secs 30, raisins secs 20, chips 30, céréales 40, muesli 50, granola 50, flocons d'avoine 40, biscuits 30, pain 50, croûtons 10
  saint-jacques 120, noix de saint-jacques 120, m&m's 45, m&ms 45, m&m 45, oreo 22, fraises tagada 30, tofu 100, houmous 30, tarama 30, guacamole 30
`;

/**
 * Ce qu'on dit = ce que la table en dit, quand la recherche prendrait un voisin. « ? » : la table n'a rien de tel, la ligne reste
 * à compléter. Le nom entier seulement : « nuggets », mais pas « nuggets de blé ».
 */
const SPOKEN = `
  pizza quatre fromages = pizza aux fromages préemballée, pizza 4 fromages = pizza aux fromages préemballée
  jambon beurre = sandwich baguette jambon beurre fait maison, sandwich jambon beurre = sandwich baguette jambon beurre fait maison
  nuggets = nuggets panée poulet, noix de saint-jacques = coquille saint-jacques noix crue, saint-jacques = coquille saint-jacques noix crue
  pamplemousse = pomelo, pain grillé = pain grillé froment tranches, moules marinières = moules marinières
  tartare de boeuf = steak haché 5% cru, steak tartare = steak haché 5% cru, pad thaï = nouilles asiatiques cuisinées
  crème au chocolat = crème dessert au chocolat, galette complète = crêpe galette jambon fromage
  salade niçoise = ?, café gourmand = ?, thé gourmand = ?, falafel pita = ?, pita falafel = ?, sandwich falafel = ?
  steak = boeuf steak haché cuit aliment moyen, café latte = café au lait, latte = café au lait, barre protéinée = ?, gratin = gratin de légumes
  yaourt non sucré = yaourt nature, yaourt sans sucre = yaourt nature, yaourt aux fruits rouges = yaourt aux fruits
  poke bowl = ?, poké bowl = ?, poke = ?, tacos = ?
`;
/** Des marques, au début du nom, tant que l'utilisateur n'a pas la leur dans sa base. */
const BRANDS = `
  oreo = biscuit chocolat fourré vanille rond noir blanc, petit écolier = biscuit sec avec tablette de chocolat, pringles = chips pomme de terre
  m&m's = confiserie au chocolat dragéifiée, m&ms = confiserie au chocolat dragéifiée, m&m = confiserie au chocolat dragéifiée
  twix = barre chocolatée biscuitée, kit kat = barre chocolatée biscuitée, kitkat = barre chocolatée biscuitée, lion = barre chocolatée biscuitée, kinder bueno = barre chocolatée biscuitée
  mars = barre chocolat au lait nougat, snickers = barre chocolatée fruits secs, danette vanille = crème dessert vanille rayon frais
  danette = crème dessert au chocolat rayon frais, activia = yaourt aux fruits, kiri = fromage blanc fondu en portion
  vache qui rit = fromage fondu en portion non enrichi, magnum = glace bâtonnet enrobage chocolat, fraise tagada = bonbon gélifié
  orangina = boisson gazeuse aux fruits sucrée aliment moyen, fanta = boisson gazeuse aux fruits sucrée aliment moyen, sprite = limonade sucrée
  prince = goûter sec fourré parfum chocolat, tagada = bonbon gélifié, haribo = bonbon gélifié
`;

/** Sans accents, sans pluriel ni mots de liaison : « noix de cajou » et « noix cajou » se valent. */
export const roots = (name: string) =>
  (fold(name).match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => !/^(de|du|des|d|la|le|les|l|au|aux|a|en|et)$/.test(word))
    .map((word) => (word.length > 3 ? word.replace(/[sx]$/, '') : word));

interface Weight {
  label: string;
  amount: number;
}
const table = (text: string) =>
  new Map<string, Weight>(
    text
      .trim()
      .split(/[,\n]/)
      .map((entry) => entry.trim().match(/^(.+) ([\d.]+)$/)!)
      .map(([, label, amount]) => [roots(label!).join(' '), { label: label!, amount: Number(amount) }]),
  );
const [pieces, plates, measured, doses] = [table(`${PIECES.trim()}, ${PLATES.trim()}`), table(PLATES), table(MEASURED), table(DOSES)];
const names = (text: string) =>
  new Map(text.trim().split(/[,\n]/).map((entry) => entry.split(' = ').map((part) => part.trim()) as [string, string]).map(([heard, term]) => [roots(heard).join(' '), term]));
const [spoken, brands] = [names(SPOKEN), names(BRANDS)];

/** Le nom le plus long de la table par lequel `name` commence : « œufs durs » trouve « œuf ». */
function startOf<T>(name: string, weights: ReadonlyMap<string, T>): T | undefined {
  const words = roots(name);
  // « une grosse pomme », mais « petit suisse » et « petit beurre » d'abord.
  for (const from of /^(petite?|grande?|grosse?|gro|moyen(ne)?|beau|belle|bon(ne)?|mini)$/.test(words[0] ?? '') ? [0, 1] : [0])
    for (let to = words.length; to > from; to--) {
      const found = weights.get(words.slice(from, to).join(' '));
      if (found) return found;
    }
  return undefined;
}

/** Ce qu'il faut chercher pour ce nom, si ce n'est pas lui. « ? » : rien dans la table. */
export const spokenAs = (name: string): string | undefined => spoken.get(roots(name).join(' '));
export const brandAs = (name: string): string | undefined => startOf(name, brands);
/** Un gras, une sauce, un condiment, du sucre : ce qui se met sur un aliment. */
export const isDose = (name: string): boolean => startOf(name, doses) !== undefined;

/** Le poids usuel d'une pièce, et son nom. */
export const pieceOf = (name: string): Weight | undefined => startOf(name, pieces);

/** Ce que pèse cette mesure de cet aliment, si l'ordinaire tromperait. */
export const measuredOf = (measure: string, name: string): number | undefined => {
  const found = startOf(`${measure} ${name}`, measured);
  return found?.amount;
};

/** Une quantité tue, quand 100 g n'ont pas de sens. `group` : celui de la fiche ; 01 plats, 09 matières grasses, 10 aides culinaires et sauces. */
export function doseOf(name: string, group: string | null): number | undefined {
  const [dose, piece] = [startOf(name, doses), pieceOf(name)];
  // « fromage blanc » n'est pas une dose de fromage.
  if (dose) return piece && roots(piece.label).length > roots(dose.label).length ? piece.amount : dose.amount;
  const plate = startOf(name, plates);
  if (plate) return plate.amount;
  if (group === '01') return !piece ? PLATE : piece.amount >= 100 ? piece.amount : undefined;
  return group === '09' ? 10 : group === '10' ? 15 : undefined;
}
