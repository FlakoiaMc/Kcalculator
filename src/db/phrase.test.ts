import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { letterAnswer } from '../../e2e/bibliotheque.ts';
import { portionsSaid } from '../core/phrase.ts';
import { prepare } from '../core/search.ts';
import { classify } from '../recipes/classify.ts';
import { buildRecipe, readMeals } from '../recipes/library.ts';
import { dishOf } from '../recipes/mine.ts';
import type { RecipeTables } from '../recipes/tables.ts';
import { knownDishes } from '../ui/add/dishes.ts';
import type { ShelfDish } from '../ui/library.ts';
import { ciqualFoods, myRecipes } from './dishes.ts';
import { foodItems } from './foods.ts';
import { entryView } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { notePhrase, readLines } from './phrase.ts';
import { addRecipeFood, createRecipe } from './recipes.ts';
import { applyReference, readReference } from './reference.ts';

const db = openNode();
await openSchema(db);
await applyReference(db, await readReference(openNode('public/ciqual.sqlite')));
const foods = (await foodItems(db)).map((item) => prepare(item));

async function read(text: string) {
  // La dernière quantité notée ne doit pas servir d'habitude à la phrase suivante (A11).
  await db.run('DELETE FROM entry');
  return (await entryView(db, await notePhrase(db, { day: '2026-12-24', time: '12:30' }, readLines(text, foods))))!;
}

test('A16 une phrase devient une entrée marquée « ≈ », nommée par ses aliments (J8)', async () => {
  const { entry, title, lines } = await read('2 œufs, 150 g de riz et une tomate');
  assert.deepEqual([entry.needs_review, entry.name, title], [1, '', 'Oeuf cru, riz blanc, tomate sans précision']);
  assert.deepEqual(lines.map(({ quantity, unit_amount, origin }) => [quantity, unit_amount, origin]), [[2, 50, 'given'], [150, 1, 'given'], [1, 120, 'given']]);
  assert.ok(lines.every(({ kcal }) => kcal !== null));
});

test('A16 I11 un aliment introuvable reste une ligne à compléter, à son poids, valeurs inconnues', async () => {
  const { lines, total } = await read('150 g de xyzzy et une banane');
  const [line] = lines;
  assert.deepEqual([line!.name, line!.food_id, line!.quantity, line!.unit_label, line!.kcal, line!.origin], ['Xyzzy', null, 150, 'g', null, 'given']);
  assert.equal(total.kcal_unknown, 1);
});

test('A16 une quantité tue prend la mesure habituelle, signalée comme supposée', async () => {
  const { lines } = await read('steak frites');
  assert.deepEqual(lines.map(({ name }) => name.split(' ')[0]), ['Boeuf,', 'Frites']);
  assert.ok(lines.every(({ origin }) => origin === 'assumed'));
});

/** La phrase | ses lignes, « ~ » pour un poids supposé | les calories plausibles. Relu à la main. */
const PHRASES = `
  dix noisettes | Noisette 10 g ~ | 53-73
  une dizaine d'amandes | Amande 12 g ~ | 62-85
  deux œufs durs | Oeuf dur 100 g ~ | 113-155
  deux œufs au plat | Oeuf au plat 100 g ~ | 133-181
  10 noix de cajou | Noix de cajou 16 g ~ | 84-114
  3 noix | Noix 15 g ~ | 90-123
  cinq olives | Olive 20 g ~ | 28-38
  cinq fraises | Fraise 60 g ~ | 17-25
  six huîtres | Huître 60 g ~ | 34-47
  deux madeleines | Madeleine 50 g ~ | 192-261
  une demi-douzaine d'huîtres | Huître 60 g ~ | 34-47
  douze escargots | Escargot 72 g ~ | 51-71
  quinze crevettes | Crevettes 150 g ~ | 117-160
  deux nems et trois samoussas | Nem ou pâté impérial 120 g ~ ; Samossa ou samoussa ou brick garni 150 g ~ | 513-695
  huit sushis et quatre makis | Sushi ou maki aux produits de la mer 240 g ~ ; Sushi ou maki aux produits de la mer 80 g ~ | 465-630
  deux merguez | Merguez 100 g ~ | 240-326
  trois chipolatas et une salade | Chipolata cuite 150 g ~ ; Salade ou chicorée frisée 100 g ~ | 382-519
  deux biscuits | Biscuit sec 16 g ~ | 58-80
  un cookie et un café | Cookie au chocolat 20 g ~ ; Café 100 g ~ | 85-116
  deux cafés | Café 200 g ~ | 2-4
  un expresso | Café expresso 40 g ~ | 2-4
  deux bières | Bière "coeur de marché" 500 g ~ | 165-225
  un verre de vin rouge | Vin rouge 125 g ~ | 80-109
  deux verres de vin | Vin 248 g | 161-219
  trois crêpes au sucre | Crêpe fourrée au sucre 150 g ~ | 517-701
  une gaufre | Gaufre bruxelloise ou liégeoise nature 50 g ~ | 127-174
  deux pancakes avec du sirop d'érable | Pancake 80 g ~ ; Sirop d'érable 15 g ~ | 277-376
  quatre carrés de chocolat noir | Chocolat noir 50 % de cacao environ 20 g | 88-120
  trois bonbons | Bonbon dragéifié 15 g ~ | 48-66
  deux galettes de riz | Galette de riz complet soufflé 16 g ~ | 51-71
  un yaourt nature avec du sucre | Yaourt ou lait fermenté 125 g ; Sucre blanc 13 g ~ | 97-132
  deux petits-suisses | Fromage frais type petit suisse 120 g ~ | 139-190
  trois abricots et deux pruneaux | Abricot 135 g ; Pruneau 16 g ~ | 81-111
  cinq dattes | Datte 40 g ~ | 97-133
  une pêche et deux figues | Pêche 130 g ~ ; Figue 80 g ~ | 95-129
  une dizaine de tomates cerises | Tomate cerise 150 g | 40-55
  vingt cerises | Ceriser 140 g ~ | 63-87
  dix framboises | Framboise 40 g ~ | 16-23
  une grappe de raisin | Raisin cru 100 g ~ | 60-82
  trois pommes de terre | Pomme de terre 300 g ~ | 241-328
  deux patates | Pomme de terre 200 g ~ | 161-219
  deux champignons | Champignon 30 g ~ | 6-9
  une endive | Endive 120 g ~ | 16-23
  deux steaks hachés | Boeuf 200 g ~ | 389-527
  un steak haché avec des frites | Boeuf 100 g ~ ; Frites de pommes de terre 100 g ~ | 375-509
  une escalope de poulet avec du riz | Poulet 120 g ; Riz blanc 150 g ~ | 341-462
  du beurre | Beurre ou assimilé sans précision sur la teneur en matière grasse 10 g ~ | 62-85
  un peu d'huile d'olive | Huile d'olive vierge extra 10 g ~ | 76-104
  avec du sucre | Sucre blanc 13 g ~ | 44-60
  du pain avec du beurre | Pain 50 g ~ ; Beurre ou assimilé sans précision sur la teneur en matière grasse 10 g ~ | 179-243
  du pain avec de la confiture | Pain 50 g ~ ; Confiture ou marmelade ou gelée 20 g ~ | 158-215
  une salade avec un peu d'huile et du vinaigre | Salade ou chicorée frisée 100 g ~ ; Huile de colza 14 g ~ ; Vinaigre 10 g ~ | 131-178
  des pâtes avec un peu de beurre et du fromage râpé | Pâtes sèches 200 g ~ ; Beurre ou assimilé sans précision sur la teneur en matière grasse 10 g ~ ; Emmental ou emmenthal 20 g ~ | 408-553
  des pâtes avec du ketchup | Pâtes sèches 200 g ~ ; Ketchup 15 g ~ | 297-403
  du riz avec de la sauce soja | Riz blanc 150 g ~ ; Sauce soja 15 g ~ | 202-275
  une cuillère de mayonnaise | Mayonnaise 15 g ~ | 88-120
  du poulet avec de la moutarde | Poulet 100 g ~ ; Moutarde 10 g ~ | 186-252
  un bol de lait demi-écrémé | Lait demi-écrémé 250 g ~ | 100-137
  lait demi écrémé | Lait demi-écrémé 206 g ~ | 83-113
  un verre de lait 1/2 écrémé | Lait demi-écrémé 206 g | 83-113
  20 g de beurre demi-sel | Beurre à 80% MG 20 g | 123-167
  un verre de lait écrémé | Lait écrémé 200 g ~ | 58-80
  un demi-avocat | Avocat 75 g | 129-176
  une demi-baguette | Pain blanc 125 g | 304-413
  un demi-litre de lait | Lait demi-écrémé 500 g | 201-274
  1 kg 200 de pommes de terre | Pomme de terre 1200 g | 967-1310
  un kilo deux cents de pommes de terre | Pomme de terre 1200 g | 967-1310
  1 l 5 de lait | Lait demi-écrémé 1500 g | 605-820
  1 kilo 5 de carottes | Carotte 1500 g | 385-521
  un litre et demi de lait | Lait demi-écrémé 1500 g | 605-820
  1 kilo et demi de tomates | Tomate sans précision 1500 g | 244-332
  1 kg 200 g de carottes | Carotte 1200 g | 308-417
  pommes de terre 1 kg 200 | Pomme de terre 1200 g | 967-1310
  1 kg 2 œufs | Oeuf cru 100 g | 119-161
  2 fois 100 g de riz | Riz blanc 200 g | 263-357
  2 x 100 g de yaourt | Yaourt ou lait fermenté 200 g | 85-116
  2x100g de yaourt | Yaourt ou lait fermenté 200 g | 85-116
  2 × 100 g de yaourt | Yaourt ou lait fermenté 200 g | 85-116
  deux fois cent grammes de pâtes | Pâtes sèches 200 g | 283-385
  yaourt 100 g x 2 | Yaourt ou lait fermenté 200 g | 85-116
  2 fois du riz | Riz blanc 150 g ~ | 197-268
  3 fois 2 tranches de jambon | Jambon cuit 240 g | 230-312
  le matin j'ai pris un café | Café 100 g ~ | 1-2
  le soir une pomme | Pomme 150 g | 68-94
  dans la soirée deux biscuits | Biscuit sec 16 g ~ | 58-80
  le midi une salade et le soir une soupe | Salade ou chicorée frisée 100 g ~ ; Soupe 250 g ~ | 106-144
  salade du soir | Salade ou chicorée frisée 100 g ~ | 22-30
  l'après-midi un thé et deux madeleines | Thé infusé 200 g ~ ; Madeleine 50 g ~ | 193-262
  au goûter un pain au chocolat | Pain au chocolat 70 g | 251-341
  deux tartines beurrées | Pain 60 g ~ | 140-191
  deux tartines beurrées avec de la confiture | Pain 60 g ~ ; Confiture ou marmelade ou gelée 20 g ~ | 182-247
  trois tartines de confiture | Pain 90 g ~ ; Confiture ou marmelade ou gelée 20 g ~ | 252-342
  une tartine | Pain 30 g ~ | 70-96
  deux tartines grillées | Pain 60 g ~ | 140-191
  une tartine de pain complet | Pain complet ou intégral 30 g ~ | 59-81
  un filet d'huile d'olive | Huile d'olive vierge extra 5 g ~ | 38-52
  un filet de poulet | Poulet 120 g | 143-195
  un filet de citron | Citron 5 g ~ | 1-2
  une livre de pain | Pain 500 g | 1173-1587
  une demi-livre de fraises | Fraise 250 g | 74-101
  une livre et demie de tomates | Tomate sans précision 750 g | 122-166
  une noisette de beurre | Beurre ou assimilé sans précision sur la teneur en matière grasse 5 g ~ | 31-43
  une noix de beurre | Beurre ou assimilé sans précision sur la teneur en matière grasse 10 g ~ | 62-85
  une pincée de sel | Sel blanc alimentaire 0.5 g ~ | 0-0
  trois tranches de saucisson | Saucisson sec 24 g ~ | 85-116
  une tranche de jambon | Jambon cuit 40 g | 38-52
  deux tranches de pain de mie avec du fromage | Pain de mie blanc 70 g ; Fromage 30 g ~ | 248-337
  deux tranches fines de jambon cru | Jambon cru 30 g ~ | 60-83
  un bol de céréales avec du lait | Céréales pour petit déjeuner 40 g ~ ; Lait demi-écrémé 206 g ~ | 219-298
  une poignée de noix | Noix 30 g ~ | 180-245
  une part de pizza | Pizza 150 g ~ | 298-404
  une pizza | Pizza 350 g ~ | 696-942
  un quart de pizza | Pizza 87.5 g ~ | 174-236
  un kebab | Sandwich grec ou kebab 350 g ~ | 809-1095
  un hamburger avec des frites et un coca | Hamburger 220 g ~ ; Frites de pommes de terre 100 g ~ ; Cola 343 g | 767-1039
  un sandwich jambon beurre | Sandwich baguette 200 g ~ | 506-686
  deux boules de glace vanille | Glace ou crème glacée 100 g ~ | 145-197
  une bouteille d'eau | Eau minérale 500 g ~ | 0-1
  une bouteille de bière | Bière "coeur de marché" 330 g ~ | 109-149
  un croissant et un jus d'orange | Croissant 50 g ; Jus d'orange 200 g ~ | 254-345
  une tasse de thé vert | Thé vert 200 g ~ | 8-12
  un chocolat chaud | Chocolat chaud 250 g ~ | 140-190
  une assiette de frites | Frites de pommes de terre 200 g ~ | 362-490
  une assiette de salade verte | Salade verte 60 g ~ | 6-10
  150 g de saumon et 200 g de brocolis | Saumon 150 g ; Brocoli 200 g | 312-423
  du fromage | Fromage 30 g ~ | 82-112
  du chocolat | Chocolat 20 g ~ | 93-127
  des amandes | Amande 30 g ~ | 156-213
  des chips | Chips de pommes de terre nature ou aromatisées 30 g ~ | 135-184
  quelques noix | Noix 15 g ~ | 90-123
  une clémentine et deux kiwis | Clémentine ou mandarine 70 g ; Kiwi 150 g | 104-142
  un melon | Melon cantaloup 500 g ~ | 254-344
  un quart de melon | Melon cantaloup 125 g ~ | 63-86
  une compote et un fromage blanc | Compote ou assimilé 100 g ~ ; Fromage blanc 100 g ~ | 136-185
  un avocat et deux œufs mollets | Avocat 150 g ; Oeuf cru 100 g | 377-512
  sel et poivre | Sel blanc alimentaire 1 g ~ ; Poivre blanc 1 g ~ | 2-4
  une omelette de 3 œufs | Omelette nature 150 g ~ | 250-338
  trois œufs brouillés avec du lard | Oeuf brouillé 150 g ~ ; Lard gras 10 g ~ | 281-382
  un pain aux raisins | Pain aux raisins 100 g ~ | 293-397
  deux tranches de rôti de porc | Porc 100 g ~ | 138-188
  un pavé de saumon | Saumon 120 g | 209-283
  deux tartines de pain beurrées | Pain 60 g ~ | 140-191
  deux tartines beurrées et un café au lait | Pain 60 g ~ ; Café au lait 200 g ~ | 177-240
  lait demi-écrémé 25 cl | Lait demi-écrémé 250 g | 100-137
  un carré d'agneau | Agneau 100 g ~ | 164-222
  huit noix de saint-jacques | Coquille Saint-Jacques 200 g ~ | 142-192
  une dizaine de frites | Frites de pommes de terre 60 g ~ | 108-147
  1 litre et quart de lait | Lait demi-écrémé 1250 g | 504-683
  1 kg et 2 pommes | Pomme 300 g | 137-187
  deux soupes | Soupe 500 g ~ | 167-228
  deux gros steaks | Boeuf 250 g ~ | 486-659
  trois yaourts aux fruits | Yaourt ou lait fermenté 375 g ~ | 290-394
  un steak de 200 g | Boeuf 200 g | 389-527
  deux steaks de 150 g | Boeuf 300 g | 583-791
  200 g de riz le soir | Riz blanc 200 g | 263-357
  le matin deux tranches de pain et le soir 150 g de poulet | Pain 60 g ~ ; Poulet 150 g | 400-543
  au soir une pomme | Pomme 150 g | 68-94
  tartine beurre confiture | Pain 30 g ~ ; Beurre ou assimilé sans précision sur la teneur en matière grasse 10 g ~ ; Confiture ou marmelade ou gelée 20 g ~ | 173-236
  tartine beurre | Pain 30 g ~ ; Beurre ou assimilé sans précision sur la teneur en matière grasse 10 g ~ | 132-180
  deux tartines avec du beurre | Pain 60 g ~ ; Beurre ou assimilé sans précision sur la teneur en matière grasse 10 g ~ | 202-275
  une tartine d'avocat | Pain 30 g ~ ; Avocat 75 g ~ | 199-271
  une tartine au fromage | Pain 30 g ~ ; Fromage 30 g ~ | 153-207
  2 tranches jambon | Jambon cuit 80 g | 76-104
  2 verres lait | Lait demi-écrémé 412 g | 166-226
  une grosse cuillère de confiture | Confiture ou marmelade ou gelée 20 g | 41-57
  une cuillère bombée de sucre | Sucre blanc 13 g | 44-60
  deux morceaux de sucre | Sucre blanc 12 g | 40-56
  un café avec deux sucres | Café 100 g ~ ; Sucre blanc 12 g | 42-57
  un café sucré | Café 100 g ~ | 1-2
  du miel | Miel 21 g ~ | 59-80
  un peu de crème fraîche | Crème ou spécialité à base de crème légère 15 g ~ | 31-43
  de la mayonnaise | Mayonnaise 15 g ~ | 88-120
  du ketchup | Ketchup 15 g ~ | 13-19
  de la vinaigrette | Sauce vinaigrette 15 g ~ | 60-82
  du sel | Sel blanc alimentaire 1 g ~ | 0-0
  une gousse d'ail | Ail 5 g | 4-7
  de l'ail | Ail 5 g ~ | 4-7
  des herbes de provence | Herbes de Provence 1 g ~ | 2-4
  un pain | Pain 60 g ~ | 140-191
  un petit pain | Petit pain grillé suédois brioché 50 g ~ | 178-243
  deux pains au lait | Pain au lait 70 g ~ | 223-303
  une brioche | Brioche 45 g ~ | 138-188
  cinq radis | Radis rouge 40 g ~ | 3-6
  trois carottes | Carotte 300 g | 77-105
  deux courgettes | Courgette 400 g | 56-77
  dix moules | Moules 50 g ~ | 41-57
  moules frites | Moules marinières 250 g ~ ; Frites de pommes de terre 100 g ~ | 377-510
  une saucisse et de la purée | Saucisse 60 g ~ ; Purée de pomme de terre 200 g ~ | 300-406
  une saucisse avec des lentilles | Saucisse 60 g ~ ; Lentille 150 g ~ | 305-413
  un burger | Burger au poulet 220 g ~ | 430-582
  deux parts de gâteau | Gâteau 200 g ~ | 697-943
  une part de tarte aux pommes | Tarte ou tartelette aux pommes 120 g ~ | 231-314
  une mousse au chocolat | Mousse au chocolat 60 g ~ | 79-107
  un éclair au chocolat | Éclair 80 g ~ | 179-243
  trois macarons | Macaron sec 45 g ~ | 166-226
  dix chouquettes | Chouquette 100 g ~ | 346-470
  quatre biscottes avec de la confiture | Biscotte classique 40 g ; Confiture ou marmelade ou gelée 20 g ~ | 175-238
  deux clémentines | Clémentine ou mandarine 140 g | 54-74
  une banane | Banane 120 g | 89-121
  quinze cacahuètes | Cacahuète 12 g ~ | 63-86
  vingt pistaches | Pistache 14 g ~ | 75-102
  quatre cornichons | Cornichon 32 g ~ | 4-6
  un verre d'eau | Eau minérale 200 g ~ | 0-1
  un verre de jus de pomme | Jus de pomme 200 g ~ | 83-113
  un coca | Cola 343 g | 116-159
  deux verres de coca | Cola 400 g ~ | 136-185
  une canette de bière | Bière "coeur de marché" 330 g ~ | 109-149
  un whisky | Whisky 40 g ~ | 85-116
  deux coupes de champagne | Champagne 240 g ~ | 155-211
  un œuf à la coque | Oeuf à la coque 50 g ~ | 60-82
  trois œufs | Oeuf cru 150 g | 178-242
  un blanc d'œuf | Oeuf 33 g ~ | 13-19
  un croque-monsieur | Croque-monsieur 150 g ~ | 322-437
  trois raviolis | Ravioli au boeuf 18 g ~ | 14-20
  une boule de pain | Pain blanc 250 g | 609-826
  un yaourt à 0 % | Yaourt ou lait fermenté 125 g ~ | 50-68
  20 g de noix et 1 kg de pommes | Noix 20 g ; Pomme 1000 g | 579-785
  500 g de fraises | Fraise 500 g | 149-202
  deux kilos cinq de pommes de terre | Pomme de terre 2500 g | 2016-2729
  1 l 50 d'eau | Eau minérale 1500 g | 0-1
  1 l 50 cl d'eau | Eau minérale 1500 g | 0-1
  riz 2 fois 100 g | Riz blanc 200 g | 263-357
  deux fois deux œufs | Oeuf cru 200 g | 238-322
  trois fois une poignée d'amandes | Amande 90 g | 470-637
  une crème dessert | Crème dessert 125 g ~ | 144-196
  un fromage de chèvre | Fromage de chèvre bûche 30 g ~ | 72-99
  un camembert | Camembert 250 g ~ | 595-805
  un quart de camembert | Camembert 62.5 g ~ | 148-202
  trois frites | Frites de pommes de terre 18 g ~ | 32-45
  une cuillère à soupe d'huile | Huile de colza 14 g | 107-145
  une cuillère à café de miel | Miel 7 g | 19-27
  une cuillère à soupe de crème fraîche | Crème ou spécialité à base de crème légère 15 g | 31-43
  un bol de soupe | Soupe 250 g ~ | 83-114
  un bol de riz | Riz blanc 150 g | 197-268
  deux bols de céréales | Céréales pour petit déjeuner 80 g ~ | 273-370
  du saucisson | Saucisson sec 30 g ~ | 106-145
  des olives | Olive 20 g ~ | 28-38
  deux barres de céréales | Barre céréalière au chocolat 50 g ~ | 191-260
  une glace | Glace ou crème glacée 60 g ~ | 87-118
  un tiramisu | Tiramisu au café 100 g ~ | 205-279
  deux pommes de terre et une saucisse | Pomme de terre 200 g ~ ; Saucisse 60 g ~ | 307-416
  un sachet de chips | Chips de pommes de terre nature ou aromatisées 30 g ~ | 135-184
  salade verte tomates mozzarella | Salade verte 100 g ~ ; Tomate sans précision 120 g ~ ; Mozzarella au lait de vache 100 g ~ | 224-304
  gratin dauphinois | Gratin dauphinois 200 g ~ | 192-260
  une demi pizza | Pizza 175 g ~ | 348-471
  la moitié d'un melon | Melon cantaloup 250 g ~ | 127-172
  un demi citron | Citron 40 g ~ | 8-12
  trois quarts d'une baguette | Pain blanc 187.5 g | 457-619
  2 tartines beurrees | Pain 60 g ~ | 140-191
  un pot de fromage blanc avec du miel | Fromage blanc 125 g ~ ; Miel 21 g ~ | 144-195
  un gâteau au chocolat | Gâteau au chocolat 80 g ~ | 253-344
  trois tranches de concombre | Concombre 21 g ~ | 2-5
  sept noisettes et un carré de chocolat | Noisette 7 g ~ ; Chocolat 5 g ~ | 61-83
huit sushis au saumon et une soupe miso | Sushi ou maki aux produits de la mer 240 g ~ ; Soupe miso 250 g ~ | 383-520
  150 g de riz non 200 g de riz et du poulet | Riz blanc 200 g ; Poulet 100 g ~ | 436-592
  deux yaourts non pardon un seul yaourt et une poire | Yaourt ou lait fermenté 125 g ; Poire 150 g | 125-170
  une glace deux boules vanille chocolat | Glace ou crème glacée 100 g ~ | 145-197
  une pizza quatre fromages | Pizza aux fromages 350 g ~ | 800-1083
  deux danette au chocolat | Crème dessert au chocolat 250 g ~ | 257-348
  un pastis | Pastis 25 g ~ | 58-79
  pas de dessert juste un café | Café 100 g ~ | 1-2
  trois oreo | Biscuit au chocolat fourré 33 g ~ | 134-183
  pringles 30 g | Chips de pommes de terre nature ou aromatisées 30 g | 135-184
  des m&m's | Confiserie au chocolat dragéifiée 45 g ~ | 193-262
  un petit écolier | Biscuit sec avec tablette de chocolat 12 g ~ | 49-67
  un pad thaï | Nouilles asiatiques cuisinées 350 g ~ | 416-564
  une pinte de bière | Bière "coeur de marché" 500 g ~ | 165-225
  un demi de bière | Bière "coeur de marché" 250 g ~ | 82-113
  un menu kebab avec frites | Sandwich grec ou kebab 350 g ~ ; Frites de pommes de terre 100 g ~ | 990-1340
  un burrito au poulet | Burritos au boeuf 300 g ~ | 433-587
  des pâtes carbonara | Pâtes à la carbonara 300 g ~ | 410-556
  un hachis parmentier | Hachis parmentier à la viande 300 g ~ | 351-477
  une salade césar | Salade César au poulet 300 g ~ | 385-521
  de la choucroute garnie | Choucroute garnie 400 g ~ | 370-502
  un pot au feu | Pot-au-feu 350 g ~ | 230-312
  pain de mie jambon fromage et un café sans sucre | Sandwich pain de mie complet 150 g ~ ; Café 100 g ~ | 307-416
  omelette de trois œufs avec du fromage râpé | Omelette nature 150 g ~ ; Emmental ou emmenthal 20 g ~ | 312-423
  quelques cacahuètes | Cacahuète 15.2 g ~ | 80-109
  euh j'ai mangé une pomme enfin deux pommes | Pomme 300 g | 137-187
  j'ai sauté le petit déjeuner puis midi une salade de pâtes | Salade de pâtes au surimi 250 g ~ | 442-598
  une salade de tomates mozzarella avec de l'huile d'olive | Tomate sans précision 120 g ; Mozzarella au lait de vache 100 g ~ ; Huile d'olive vierge extra 10 g ~ | 288-391
  un pancake au sirop d'érable | Pancake 40 g ~ ; Sirop d'érable 15 g ~ | 156-212
  un smoothie à la banane | Smoothie 250 g ~ | 127-174
  un activia aux fruits | Yaourt ou lait fermenté 125 g ~ | 96-132
  un twix et un café | Barre chocolatée biscuitée 50 g ~ ; Café 100 g ~ | 210-285
  un kiri avec du pain | Fromage blanc fondu en portion 18 g ~ ; Pain 50 g ~ | 163-222
  un magnum amande | Glace ou crème glacée 80 g ~ | 223-303
  six fraises tagada | Bonbon gélifié 30 g ~ | 86-117
  un artichaut vinaigrette | Artichaut 120 g ~ ; Sauce vinaigrette 15 g ~ | 106-145
  des noix de saint jacques avec de la fondue de poireaux | Coquille Saint-Jacques 120 g ~ ; Fondue de poireau 100 g ~ | 134-183
  un paquet de chips | Chips de pommes de terre nature ou aromatisées 100 g ~ | 452-612
  une vache qui rit | Fromage fondu en portion 17 g ~ | 34-47
  une demi avocat sur du pain grillé | Avocat 75 g ; Pain grillé au froment 50 g ~ | 298-405
  une omelette aux champignons | Omelette aux champignons 150 g ~ | 159-216
  une part de lasagnes | Lasagnes ou canellonis à la viande 300 g ~ | 341-463
  du boeuf bourguignon avec trois pommes de terre | Boeuf bourguignon 200 g ~ ; Pomme de terre 300 g ~ | 385-522
  six nuggets avec sauce barbecue | Nuggets ou croquette panée de poulet 108 g ~ ; Sauce barbecue 15 g ~ | 246-334
  un tartare de boeuf avec des frites | Boeuf 180 g ~ ; Frites de pommes de terre 100 g ~ | 379-515
  des moules frites et un verre de vin blanc | Moules marinières 250 g ~ ; Frites de pommes de terre 100 g ~ ; Vin blanc sec 125 g ~ | 435-589
  une galette complète et une bolée de cidre | Crêpe ou galette complète 200 g ~ ; Cidre 200 g ~ | 434-588
  un demi pamplemousse | Pomelo 125 g ~ | 35-49
  deux dattes et un thé à la menthe | Datte 16 g ~ ; Thé infusé 200 g ~ | 39-54
  six makis saumon | Sushi ou maki aux produits de la mer 120 g ~ | 174-236
  200 g de brocolli | Brocoli 200 g | 51-69
  des spagettis bolognaise | Pâtes à la bolognaise 300 g ~ | 295-401
  un yaourt aux fruits rouges | Yaourt ou lait fermenté 125 g ~ | 96-132
  un plat de pâtes | Pâtes sèches 200 g | 283-385
  du poulet sauté | Poulet 100 g ~ | 173-235
  un yaourt non sucré | Yaourt ou lait fermenté 125 g | 53-73
  un kinder bueno | Barre chocolatée biscuitée 43 g ~ | 179-244
  une boîte de thon | Thon 110 g ~ | 133-181
  un orangina | Boisson gazeuse aux fruits 330 g ~ | 125-170
  un verre de rosé | Vin rosé 125 g ~ | 73-100
`;
for (const row of PHRASES.trim().split('\n')) {
  const [text, wanted, range] = row.split(' | ').map((cell) => cell.trim());
  test(`A16 « ${text} »`, async () => {
    const { lines, total } = await read(text!);
    const got = lines.map(({ name, quantity, unit_amount, origin }) => {
      const grams = Math.round(quantity * unit_amount * 10) / 10;
      return `${name.split(/[,(]/)[0]!.trim()} ${grams} g${origin === 'assumed' ? ' ~' : ''}`;
    });
    assert.equal(got.join(' ; '), wanted);
    const [least, most] = range!.split('-').map(Number);
    assert.ok(total.kcal! >= least! && total.kcal! <= most!, `${total.kcal} kcal`);
  });
}

test('A16 I11 un plat ou une marque que la base n’a pas reste « ? », jamais son voisin', async () => {
  for (const text of ['deux tacos', 'un poke bowl saumon', 'un falafel pita', 'un café gourmand', 'une salade niçoise', 'un spritz', 'une barre protéinée']) {
    const { lines, total } = await read(text);
    assert.deepEqual(lines.map(({ food_id, kcal }) => [food_id, kcal]), [[null, null]], text);
    assert.equal(total.kcal_unknown, 1, text);
  }
  assert.equal((await read('deux tacos')).lines[0]!.name, 'Tacos');
});

test('A16 un compte ne multiplie jamais un contenant, ni 100 g', async () => {
  for (const name of ['salade', 'huile', 'lait', 'riz', 'miel', 'céréales', 'xyzzy']) {
    const once = (await read(`du ${name}`)).lines[0]!;
    const [line] = (await read(`dix ${name}`)).lines;
    assert.deepEqual([line!.quantity, line!.unit_label, line!.origin], [once.quantity, once.unit_label, 'assumed'], name);
  }
});

test('A11 A16 la dernière quantité notée reste l’habituelle, même pour un corps gras', async () => {
  await read("25 g d'huile d'olive");
  const view = (await entryView(db, await notePhrase(db, { day: '2026-12-24', time: '13:00' }, readLines("de l'huile d'olive", foods))))!;
  assert.deepEqual([view.lines[0]!.quantity, view.lines[0]!.unit_label], [25, 'g']);
});

// ------------------------------------------------- « Détailler » : un plat dont l'appli connaît la composition

const tables = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as RecipeTables;
const about = { tables, foods: await ciqualFoods(db), month: 12, choices: {} };
/** La bibliothèque des essais (e2e/bibliotheque.ts) et mes recettes, comme src/ui/library.ts les calcule. */
async function shelf(): Promise<ShelfDish[]> {
  const mine = (await myRecipes(db)).map((recipe) => {
    const [ref, dish] = [`recipe:${recipe.id}`, dishOf(recipe, tables)];
    return { ...dish, ref, portions: recipe.yield_portions, photo: null, photo_file: null, source: null, mealId: null, ...classify(ref, dish, about) };
  });
  const theirs = [...'abcdefghijklmnopqrstuvwxyz'].flatMap((letter) => readMeals(letterAnswer(letter))).flatMap((meal) => {
    const { recipe } = buildRecipe(meal, tables, about.foods);
    return recipe ? [{ ...recipe, photo_file: null, mealId: meal.id, ...classify(recipe.ref, recipe, about) }] : [];
  });
  return [...mine, ...theirs];
}
const library = await shelf();
const moussaka = library.find(({ ref }) => ref === 'mealdb:53006')!;

async function tell(text: string, strict = false) {
  await db.run('DELETE FROM entry');
  const lines = readLines(text, foods, knownDishes({ dishes: await shelf(), strict }));
  return (await entryView(db, await notePhrase(db, { day: '2026-12-24', time: '12:30' }, lines)))!;
}
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} et non ${b}`);

for (const [phrase, portions] of [
  ['une part de moussaka', 1],
  ['de la moussaka', 1],
  ['j’ai mangé une moussaka ce midi', 1],
  ['deux parts de moussaka', 2],
  ['une demi-part de moussaka', 0.5],
  ['une assiette de moussaka', 1],
  ['300 g de moussaka', 300 / moussaka.grams!],
  ['moussaka 300 g', 300 / moussaka.grams!],
] as const)
  test(`A16 A17 « ${phrase} » entre avec ses aliments, sous son nom`, async () => {
    const { entry, lines, total, picture, grams } = await tell(phrase);
    assert.deepEqual([entry.name, entry.from_recipe, entry.needs_review, lines.length], ['Moussaka', 'mealdb:53006', 1, 8]);
    assert.equal(picture.dish, 'mealdb:53006');
    near(grams!, portions * moussaka.grams!);
    near(total.kcal, portions * moussaka.totals.kcal);
  });

test('A16 A17 « moussaka et une pomme » : les aliments du plat, puis la pomme ; l’entrée dit les deux', async () => {
  for (const [phrase, name] of [['moussaka et une pomme', 'Moussaka, pomme'], ['une pomme et une part de moussaka', 'Pomme, moussaka']] as const) {
    const { entry, lines, total } = await tell(phrase);
    assert.deepEqual([entry.name, entry.portions, entry.needs_review, lines.length], [name, 1, 1, 9]);
    const apple = lines.at(phrase.startsWith('moussaka') ? -1 : 0)!;
    assert.match(apple.name, /^Pomme, /);
    near(total.kcal, moussaka.totals.kcal + apple.amounts.kcal!);
  }
});

test('A16 deux plats dans une phrase, et un aliment introuvable, gardent chacun leur place', async () => {
  const { entry, lines } = await tell('200 g de moussaka, du xyzzy et une part de ratatouille');
  assert.equal(entry.from_recipe, 'mealdb:53006');
  const at = lines.findIndex(({ name }) => name === 'Xyzzy');
  assert.equal(at, 8);
  assert.equal(lines[at]!.kcal, null);
  assert.ok(lines.length > 10);
});

test('A16 un nom de plat qui contient « et » ne se coupe pas', async () => {
  const { entry, lines } = await tell('une part de crumble aux pommes et aux mûres et un café');
  assert.equal(entry.name, 'Crumble aux pommes et aux mûres, café');
  assert.match(lines.at(-1)!.name, /^Café/);
});

test('A16 sous un autre nom, ou un nom de plus, un plat reste une ligne', async () => {
  for (const phrase of ['une part de lasagnes', '300 g de gratin dauphinois', 'une moussaka végétarienne']) {
    const { entry, lines } = await tell(phrase);
    assert.deepEqual([lines.length, entry.from_recipe], [1, null], phrase);
  }
});

test('A16 mes recettes d’abord ; « 300 g » se lit au poids du plat cuit', async () => {
  const beef = foods.find(({ item }) => item.source_code === '6254')!.item.id;
  const id = await createRecipe(db, { name: 'La moussaka', yield_portions: 4, cooked_weight: 1200 });
  await addRecipeFood(db, id, beef, { quantity: 1000, unit_label: 'g', unit_amount: 1 });
  try {
    const { entry, lines, total } = await tell('600 g de moussaka');
    assert.deepEqual([entry.name, entry.from_recipe, lines.length], ['La moussaka', `recipe:${id}`, 1]);
    near(total.kcal, 2 * lines[0]!.kcal! * 2.5);
  } finally {
    await db.run('DELETE FROM recipe');
  }
});

test('A16 R17 avec « Low FODMAP strict », sa version adaptée', async () => {
  const dish = library.find(({ ref }) => ref === 'mealdb:53011')!;
  const { lines } = await tell(`une part de ${dish.title.toLowerCase()}`, true);
  assert.equal(lines.length, dish.lines.length - 1); // sans l'ail
});

test('A16 des pièces ne sont pas des parts, un bol dit un poids, une part sans poids connu compte pour une', () => {
  const said = (name: string, quantity: number | null, unit: Parameters<typeof portionsSaid>[0]['unit'] = null) => ({ name, quantity, unit });
  assert.equal(portionsSaid(said('blinis', 3), 90), 0.5); // 3 × 15 g
  assert.equal(portionsSaid(said('soupe à la tomate', 1, 'bol'), 500), 0.5);
  assert.equal(portionsSaid(said('chili', 300, 'g'), null), 1);
  assert.equal(portionsSaid(said('chili', 1, 'g'), 300), 0.05);
});
