import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { BODY_PHOTOS } from '../src/db/analysis.ts';
import type { Db } from '../src/db/db.ts';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { month } from './decor.ts';
import { checkScreen } from './ecran.ts';

/** Photos de progression : dessinées ici, jamais de vraies. */
const now = '2026-12-24T12:30';
const DAYS = ['2026-10-01', '2026-10-20', '2026-11-12', '2026-12-03', '2026-12-24'];
const KEPT = 'Gardées sur cet iPhone seulement. La sauvegarde ne les contient pas, et supprimer l\'icône les efface.';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const screen = (page: Page) => page.getByRole('region', { name: 'Photos de progression' });
/** Les photos en grand, sans la bande de vignettes. */
const shown = (page: Page) => screen(page).locator('button[aria-label^="Photo"] img');

/** Une silhouette de formes simples, en base64. `hue` : pour reconnaître chacune à l'œil. */
const drawn = (page: Page, hue: number) =>
  page.evaluate((hue) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1008, height: 1344 });
    const g = canvas.getContext('2d')!;
    g.fillStyle = `hsl(${hue} 30% 78%)`;
    g.fillRect(0, 0, 1008, 1344);
    g.fillStyle = `hsl(${hue} 35% 38%)`;
    g.beginPath();
    g.arc(504, 330, 120, 0, 7);
    g.fill();
    g.beginPath();
    g.roundRect(330, 480, 348, 520, 120);
    g.fill();
    g.fillRect(380, 900, 100, 444);
    g.fillRect(528, 900, 100, 444);
    return canvas.toDataURL('image/jpeg', 0.8).split(',')[1]!;
  }, hue);

/** Un mois de vie et cinq photos, de octobre à aujourd'hui. */
async function openWith(page: Page, days = DAYS) {
  const seed = async (db: Db) => {
    await month(db);
    await writeState(db, BODY_PHOTOS, days.map((day) => ({ day, file: `${day}.jpg` })));
  };
  await openApp(page, { now, seed });
  const photos = [];
  for (const [i, day] of days.entries()) photos.push({ name: `${day}.jpg`, base64: await drawn(page, 20 + 65 * i) });
  await page.evaluate(async (photos) => {
    await new Promise<void>((done) => {
      const opening = indexedDB.open('kcalculator-photos', 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('photos');
      opening.onsuccess = () => {
        const writing = opening.result.transaction('photos', 'readwrite');
        for (const { name, base64 } of photos) writing.objectStore('photos').put(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer, name);
        writing.oncomplete = () => (opening.result.close(), done());
      };
    });
  }, photos);
  await page.reload();
  await button(page, 'Progrès').click();
}

const openCompare = async (page: Page) => {
  await button(page, /^Comparer/).click();
  await expect(shown(page)).toHaveCount(2);
};

async function choose(page: Page, name: string, hue: number) {
  const buffer = Buffer.from(await drawn(page, hue), 'base64');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, name).click()]);
  await chooser.setFiles({ name: 'corps.jpg', mimeType: 'image/jpeg', buffer });
  return chooser.element().getAttribute('capture');
}

test('S2 aucune photo : une invite, la première s’ajoute depuis Progrès, la suivante depuis l’écran', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await button(page, 'Progrès').click();
  await button(page, 'Ajouter une photo').scrollIntoViewIfNeeded();
  await checkScreen(page, 'corps-carte-vide');
  expect(await choose(page, 'Ajouter une photo', 20)).toBeNull();
  await button(page, /^Comparer les photos/).or(button(page, /^Voir la photo/)).click();
  await expect(shown(page)).toHaveCount(1);
  await checkScreen(page, 'corps-une');
  expect(await choose(page, 'Prendre une photo', 200)).not.toBeNull();
  await expect(shown(page)).toHaveCount(2);
  await expect(page.getByText(KEPT)).toBeVisible();
});

test('S2 la carte montre les deux extrêmes, l’écran en compare deux au choix, dates et poids', async ({ page }) => {
  await openWith(page);
  const card = button(page, /^Comparer/);
  await expect(card).toHaveAccessibleName(/jeudi 1er octobre, 84,6.kg .*Aujourd'hui, 80,3.kg/);
  await card.scrollIntoViewIfNeeded();
  await expect(card.locator('img')).toHaveCount(2);
  await checkScreen(page, 'corps-carte');
  await openCompare(page);
  await checkScreen(page, 'corps-ecran');
  const left = button(page, /^Photo de gauche/);
  await left.click();
  await button(page, /^Choisir jeudi 12 novembre/).click();
  await expect(left).toHaveAccessibleName(/jeudi 12 novembre, 8\d,\d.kg/);
  await button(page, /^Photo de droite/).click();
  await button(page, /^Choisir jeudi 12 novembre/).click(); // déjà à gauche : les deux s'échangent
  await expect(left).toHaveAccessibleName(/Aujourd'hui/);
});

test('S2 « Masquer le poids » le retire partout, et s’en souvient', async ({ page }) => {
  await openWith(page);
  await openCompare(page);
  await expect(screen(page).getByText(/80,3.kg/)).toBeVisible();
  await page.getByRole('switch', { name: 'Masquer le poids' }).click();
  await expect(screen(page).getByText(/\d.kg/)).toHaveCount(0);
  await expect(button(page, /^Photo de droite/)).not.toHaveAccessibleName(/kg/);
  await button(page, 'Retour').click();
  await expect(button(page, /^Comparer/)).not.toHaveAccessibleName(/kg/);
});

test('J15 D12 changer la date d’une photo, la supprimer, « Annuler » : elle survit au rechargement', async ({ page }) => {
  await openWith(page, DAYS.slice(3));
  await openCompare(page);
  await button(page, "Date, Aujourd'hui").click();
  await button(page, /mardi 22 décembre/).click();
  await expect(button(page, /^Photo de droite, mardi 22 décembre/)).toBeVisible();
  await button(page, 'Supprimer cette photo').click();
  await expect(shown(page)).toHaveCount(1);
  await button(page, 'Annuler').click();
  await expect(shown(page)).toHaveCount(2);
  await page.reload();
  await button(page, 'Progrès').click();
  await expect(button(page, /^Comparer/).locator('img')).toHaveCount(2);
  await expect(button(page, /^Comparer/)).toHaveAccessibleName(/mardi 22 décembre/);
});

test('D6 D12 une photo de progression ne sort jamais : aucun appel, rien dans l’export', async ({ page }) => {
  await page.addInitScript(() => (navigator.canShare = () => false));
  await openApp(page, { now, seed: async () => {} });
  await button(page, 'Progrès').click();
  await expect(button(page, 'Ajouter une photo')).toBeVisible();
  const calls: string[] = [];
  page.context().on('request', (request) => {
    // Le pack de produits se charge au lancement, sans rien envoyer.
    const pack = request.method() === 'GET' && /\/produits_fr\.sqlite\?v=\w+$/.test(request.url());
    if (/^http/.test(request.url()) && !pack) calls.push(`${request.method()} ${request.url()}`);
  });
  await choose(page, 'Ajouter une photo', 20);
  await button(page, /^Voir la photo/).click();
  await expect(shown(page)).toHaveCount(1);
  await button(page, 'Retour').click();
  expect(calls).toEqual([]);
  await button(page, 'Réglages').click();
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Exporter').click()]);
  const file = await readFile(await download.path());
  expect(file.includes(BODY_PHOTOS)).toBe(true); // la liste y est, c'est bien la bonne base
  expect(file.includes(Buffer.from([0xff, 0xd8, 0xff]))).toBe(false); // l'en-tête d'un JPEG
  expect(file.includes('data:image')).toBe(false);
  expect(calls).toEqual([]);
});

test('S2 un fichier qui n’est pas une image se dit, sans rien ajouter', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await button(page, 'Progrès').click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Ajouter une photo').click()]);
  await chooser.setFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('texte') });
  await expect(page.getByText("Cette image ne s'ouvre pas. Choisis-en une autre.")).toBeVisible();
  await expect(button(page, /^Voir la photo/)).toHaveCount(0);
});
