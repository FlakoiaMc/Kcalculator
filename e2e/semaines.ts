/** Des semaines types pour l'onglet Analyse (S18 à S23), avec les vraies fiches Ciqual : une par style, et de quoi en manquer. */
import { addDays } from '../src/core/day.ts';
import type { Db } from '../src/db/db.ts';
import { addFoods, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';

/** Le nom court, et le code de sa fiche. */
const CODES: Record<string, string> = {
  ...{ 'pain complet': '7110', quinoa: '9341', 'riz complet': '9103', baguette: '7001', pâtes: '9811', riz: '9104', 'pommes de terre': '4003', frites: '4032' },
  ...{ lentilles: '20587', 'pois chiches': '20507', tofu: '20904', 'haricots verts': '20030', épinards: '20027', carottes: '20353', tomates: '20385', salade: '20031' },
  ...{ orange: '13034', kiwi: '13021', pomme: '13039', "jus d'orange": '2070', noix: '15005', amandes: '15000', saumon: '26230', sardines: '26034', cabillaud: '25997' },
  ...{ poulet: '36018', bœuf: '6255', porc: '28105', jambon: '28900', saucisson: '30300', œufs: '22000', yaourt: '19593', lait: '19033', comté: '12110' },
  ...{ "huile d'olive": '17270', beurre: '16400', crème: '19415', gâteau: '23588', café: '18004', vin: '5214', cola: '18018', pizza: '25516' },
};
const TIMES = ['08:00', '12:30', '19:30'];

/** Un texte par jour, « matin | midi | soir », chaque aliment avec son poids servi. */
export type Week = readonly string[];

export const WEEKS = {
  mediterranean: [
    "pain complet 60, huile d'olive 5, orange 150, café 200 | saumon 130, quinoa 150, haricots verts 200, huile d'olive 10 | lentilles 150, carottes 100, salade 50, huile d'olive 10, yaourt 125",
    "pain complet 60, beurre 10, kiwi 80, café 200 | poulet 120, riz complet 150, tomates 200, huile d'olive 10 | œufs 110, épinards 200, pain complet 50, huile d'olive 10",
    "pain complet 60, beurre 10, orange 150, café 200 | sardines 100, pommes de terre 200, salade 80, huile d'olive 10, noix 30 | pâtes 200, tomates 150, comté 30, huile d'olive 10",
    "pain complet 60, beurre 10, café 200 | bœuf 100, haricots verts 200, riz complet 150, huile d'olive 10 | cabillaud 150, carottes 200, quinoa 120, huile d'olive 10, kiwi 80",
    "pain complet 60, beurre 10, orange 150, café 200 | jambon 40, lentilles 60, salade 80, tomates 150, huile d'olive 10 | œufs 110, épinards 200, pain complet 50, beurre 10, yaourt 125",
    "pain complet 60, beurre 10, café 200 | poulet 100, quinoa 150, haricots verts 200, huile d'olive 10, noix 30 | pâtes 200, tomates 200, comté 30, huile d'olive 10",
    "pain complet 60, beurre 10, orange 150, café 200 | saumon 120, riz complet 150, épinards 150, huile d'olive 10, amandes 30 | pommes de terre 200, œufs 110, salade 50, huile d'olive 10, pomme 150, vin 120",
  ],
  vegetarian: [
    'baguette 80, beurre 10, café 200 | pâtes 250, tomates 100, comté 30 | œufs 110, pommes de terre 200, salade 40, beurre 10',
    'baguette 80, beurre 10, café 200 | lentilles 150, riz 150, yaourt 125 | pâtes 200, crème 40, comté 40',
    'baguette 80, beurre 10, pomme 150 | tofu 120, riz 200, carottes 100 | œufs 110, baguette 60, salade 40, beurre 10',
    'baguette 80, beurre 10, café 200 | pâtes 250, tomates 100, comté 40 | pommes de terre 250, comté 50, salade 40',
    'baguette 80, beurre 10, orange 150 | tofu 120, riz 200, haricots verts 100 | pois chiches 60, pâtes 200, yaourt 125',
  ],
  pescetarian: [
    'baguette 60, beurre 10, café 200 | saumon 130, riz 200, haricots verts 120 | pâtes 200, tomates 100, comté 30',
    'baguette 60, beurre 10, orange 150 | œufs 110, pommes de terre 200, salade 40, beurre 10 | cabillaud 150, riz 150, crème 20',
    'baguette 60, beurre 10, café 200 | lentilles 120, carottes 100, yaourt 125 | pâtes 200, comté 30, salade 40',
    'baguette 60, beurre 10, pomme 150 | sardines 80, baguette 60, salade 60 | œufs 110, épinards 150, crème 20, riz 100',
  ],
  flexitarian: [
    'baguette 60, beurre 10, café 200 | pâtes 200, tomates 100, comté 30 | lentilles 150, carottes 150, yaourt 125',
    'baguette 60, beurre 10, pomme 150 | poulet 80, riz 150, haricots verts 150, beurre 5 | œufs 110, salade 80, baguette 50',
    'baguette 60, beurre 10, café 200 | tofu 120, riz 150, carottes 150 | pommes de terre 250, comté 30, salade 80, yaourt 125',
    'baguette 60, beurre 10, orange 150 | pois chiches 150, tomates 200, salade 50 | pâtes 200, jambon 40, crème 20, yaourt 125',
    'baguette 60, beurre 10, café 200 | œufs 110, épinards 200, riz 100 | lentilles 150, carottes 150, yaourt 125',
  ],
  meaty: [
    "baguette 80, beurre 15, jus d'orange 200 | bœuf 180, frites 200, cola 330 | poulet 150, pâtes 200, crème 30",
    'baguette 80, beurre 15, café 200 | porc 160, riz 200, haricots verts 80 | saucisson 50, comté 40, baguette 80, vin 150',
    'gâteau 80, lait 250 | pizza 300, cola 330 | bœuf 150, frites 200, salade 40',
    "baguette 80, beurre 15, jus d'orange 200 | jambon 80, pâtes 250, crème 30, gâteau 100 | porc 180, pommes de terre 250, beurre 10",
    'baguette 80, beurre 15, café 200 | poulet 180, riz 200, tomates 100 | saucisson 60, baguette 100, comté 40, pomme 150',
  ],
} satisfies Record<string, Week>;

/** Sept fois le même jour, où il ne manque que du poisson. */
export const NO_FISH: Week = Array.from({ length: 7 }, () => "pain complet 60, orange 170 | poulet 120, lentilles 100, haricots verts 250, huile d'olive 10 | œufs 110, quinoa 150, amandes 15");

/** Note ces jours en finissant à la veille de `today`, moins `ago` jours. Un jour vide se saute. */
export async function eatWeek(db: Db, week: Week, today: string, ago = 0): Promise<void> {
  const rows = await db.all<{ id: number; code: string }>("SELECT id, source_code AS code FROM food WHERE source = 'ciqual'");
  const ids = new Map(rows.map(({ id, code }) => [code, id]));
  for (const [i, text] of week.entries()) {
    for (const [meal, foods] of text.split('|').entries()) {
      if (!foods.trim()) continue;
      const entry = await createEntry(db, { day: addDays(today, i - week.length - ago), time: TIMES[meal]! });
      await addFoods(db, entry, foods.split(',').map((item) => {
        const [, name = '', grams] = /^\s*(.+) (\d+)\s*$/.exec(item)!;
        return { foodId: ids.get(CODES[name]!)!, q: { quantity: Number(grams), unit_label: 'g', unit_amount: 1 } };
      }));
    }
  }
}

/** Une semaine type et la Sèche du PRD, valable depuis longtemps. */
export const living = (week: Week, today: string, also?: (db: Db) => Promise<void>) => async (db: Db): Promise<void> => {
  await saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, addDays(today, -100));
  await eatWeek(db, week, today);
  await also?.(db);
};
