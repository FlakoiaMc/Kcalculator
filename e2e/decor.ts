/** Un mois de vie dans l'appli, pour regarder les écrans pleins : repas variés, pesées, séances, eau, cibles. */
import type { Page } from '@playwright/test';
import { addDays } from '../src/core/day.ts';
import { weigh, writeBody } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { applyProposal } from '../src/db/setups.ts';
import { addWater } from '../src/db/water.ts';
import { addWorkout } from '../src/db/workouts.ts';

/** Le dernier jour du décor : le 24 décembre 2026, un jeudi. */
export const TODAY = '2026-12-24';
export const PHOTO = 'plat.jpg';

type Dish = [time: string, name: string, foods: [like: string, grams: number][]];
const MENUS: Dish[][] = [
  [
    ['08:05', '', [['Flocon d%avoine%', 60], ['Lait demi-écrémé%', 200], ['Banane%crue%', 120]]],
    ['12:30', 'Poulet, riz, haricots verts', [['Poulet, filet%cuit%', 160], ['Riz blanc, cuit%', 180], ['Haricot vert%cuit%', 150]]],
    ['19:45', '', [['Saumon%cuit%', 130], ['Pomme de terre%cuite%', 200], ['Brocoli%cuit%', 150]]],
  ],
  [
    ['07:50', '', [['Pain%complet%', 80], ['Beurre%doux%', 12], ['Confiture%', 25]]],
    ['12:45', '', [['Oeuf%dur%', 120], ['Tomate%crue%', 180], ['Pain%baguette%', 60]]],
    ['16:15', '', [['Pomme%crue%', 150], ['Amande%', 25]]],
    ['20:00', 'Pâtes au thon', [['Pâtes%cuites%', 220], ['Thon%égoutté%', 90], ['Emmental%', 30]]],
  ],
  [
    ['08:30', '', [['Yaourt%nature%', 250], ['Miel%', 15], ['Kiwi%cru%', 90]]],
    ['13:00', '', [['Steak haché%cuit%', 125], ['Frite%', 150], ['Salade%', 60]]],
    ['20:15', '', [['Soupe%légume%', 300], ['Fromage%chèvre%', 45], ['Pain%baguette%', 50]]],
  ],
];

const idOf = async (db: Db, like: string) =>
  (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND name LIKE ? ORDER BY length(name) LIMIT 1", [like]))?.id;

/** `days` : combien de jours sont notés avant aujourd'hui. Un jour sur neuf reste vide, comme dans la vraie vie. */
export async function month(db: Db, days = 40): Promise<void> {
  await writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });
  for (let i = 0; i <= 12; i++) await weigh(db, addDays(TODAY, -84 + 7 * i), Math.round((84.6 - 0.36 * i + (i % 3) * 0.2) * 10) / 10);
  const target = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
  const trace = { day: '2026-10-01', kg: 84.6, bmr: 1780, nap: 1.377, dej: 2451, protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false };
  await applyProposal(db, { target, goal: 'cut', delta: -0.2, sport_mode: 'daily', trace, setupId: null }, target, '2026-10-01');
  for (let back = days; back >= 0; back--) {
    const day = addDays(TODAY, -back);
    if (back % 23 === 20) continue;
    const dishes = MENUS[back % 3]!;
    for (const [i, [time, name, foods]] of dishes.slice(0, back ? undefined : 2).entries()) {
      const entry = await createEntry(db, { day, time, name, photo_file: back === 0 && i === 1 ? PHOTO : null });
      for (const [like, grams] of foods) {
        const food = await idOf(db, like);
        if (food) await addFood(db, entry, food, { quantity: Math.round(grams * (1 + ((back * 7) % 5) / 12)), unit_label: 'g', unit_amount: 1 });
      }
    }
    if (back % 4 === 0) await addWorkout(db, { day, time: '18:10', activity_id: 'run', name: 'Course à pied', minutes: 40, met: 10, net_kcal: 425 });
    await addWater(db, day, back ? 1250 : 750);
  }
}

/** Range une fausse photo de plat sous le nom que cite le décor, puis relance l'appli. */
export async function plate(page: Page): Promise<void> {
  await page.evaluate(async (name) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1344, height: 1008 });
    const g = canvas.getContext('2d')!;
    const disc = (x: number, y: number, r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    g.fillStyle = '#8a6a4f';
    g.fillRect(0, 0, 1344, 1008);
    disc(672, 504, 440, '#f7f4ee');
    disc(672, 504, 370, '#fffdf8');
    for (let i = 0; i < 90; i++) disc(520 + ((i * 53) % 190), 330 + ((i * 97) % 260), 13, '#fdf6df');
    for (let i = 0; i < 26; i++) disc(740 + ((i * 41) % 210), 300 + ((i * 67) % 190), 20, i % 2 ? '#4f8a3a' : '#6aa84f');
    disc(760, 660, 120, '#c8823a');
    disc(690, 700, 95, '#dd9a4e');
    const bytes = await (await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob!), 'image/jpeg', 0.8))).arrayBuffer();
    await new Promise<void>((done, fail) => {
      const opening = indexedDB.open('kcalculator-photos', 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('photos');
      opening.onerror = () => fail(opening.error);
      opening.onsuccess = () => {
        const writing = opening.result.transaction('photos', 'readwrite');
        writing.objectStore('photos').put(bytes, name);
        writing.oncomplete = () => (opening.result.close(), done());
      };
    });
  }, PHOTO);
  await page.reload();
}
