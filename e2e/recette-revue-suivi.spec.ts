/** Recette de la revue (doc/plans/revue.md) : le suivi. Ce qui est parti ne laisse pas de trace, ce qui reste ne bouge pas. */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { weigh } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { openSchema } from '../src/db/migrate.ts';
import { openNode } from '../src/db/node.ts';
import { writeState } from '../src/db/state.ts';
import { saveTargets, setRollover } from '../src/db/targets.ts';
import { openApp, plus } from './app.ts';
import { month, PHOTO, plate, TODAY } from './decor.ts';
import { checkScreen } from './ecran.ts';

const now = `${TODAY}T12:40`;
const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
/** L'onglet Analyse, sur « Corps » (S16). */
const toBody = async (page: Page) => {
  await tab(page, 'Analyse');
  await page.getByRole('radio', { name: 'Corps' }).check({ force: true });
};
const pesees = (page: Page) => page.getByRole('region', { name: 'Pesées' });
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Ce que laisse l'appli d'avant la revue : séances, eau, photos de progression, et leurs réglages. */
async function leftovers(db: Db): Promise<void> {
  await db.run("INSERT INTO workout (day, time, activity_id, name, minutes, met, net_kcal) VALUES (?, '18:00', 'musculation', 'Musculation', 60, 6, 510)", [TODAY]);
  await db.run("INSERT INTO workout (day, time, name, net_kcal) VALUES ('2026-12-22', '18:00', 'Natation', 300)");
  await db.run('INSERT INTO water (day, ml) VALUES (?, 750)', [TODAY]);
  await writeState(db, 'body.photos', [{ day: '2026-12-01', file: 'corps.jpg' }]);
  await writeState(db, 'body.photos.hideKg', true);
}

/** Une sauvegarde de l'appli publiée avant la revue : schéma 1, sans ai_call. */
async function oldBackup(fill: (db: Db) => Promise<void>): Promise<Buffer> {
  const folder = await mkdtemp(join(tmpdir(), 'kcal-'));
  const db = openNode(join(folder, 'v1.db'));
  try {
    await openSchema(db, { migrations: [] });
    await fill(db);
    expect((await db.get<{ user_version: number }>('PRAGMA user_version'))!.user_version).toBe(1);
  } finally {
    await db.close();
  }
  const bytes = await readFile(join(folder, 'v1.db'));
  await rm(folder, { recursive: true });
  return bytes;
}

async function importFile(page: Page, buffer: Buffer): Promise<void> {
  await tab(page, 'Réglages');
  const picking = page.waitForEvent('filechooser');
  await button(page, 'Importer').click();
  await (await picking).setFiles({ name: 'kcalculator-2026-12-20.db', mimeType: 'application/octet-stream', buffer });
  await button(page, 'Remplacer').click();
}

const WORDS = /s[ée]ances?|\beau\b|verre d|hydrat|jalons?|m[ée]daill|troph|d[’']affil[ée]e|\bs[ée]ries?\b|progression|muscu|natation|\+\s?510/i;
/** Tout ce qui se lit ou se dit sur l'écran. */
const said = (page: Page) =>
  page.evaluate(() => {
    const out = [document.body.innerText];
    for (const el of document.querySelectorAll('*')) for (const name of ['aria-label', 'title', 'alt', 'placeholder']) out.push(el.getAttribute(name) ?? '');
    return out.join('\n').split('\n').map((line) => line.trim()).filter(Boolean);
  });

const DAYS = [['2026-12-21', 1861], ['2026-12-22', 1800], ['2026-12-23', 1900]] as const;
const seedDays = async (db: Db, rollover = 0) => {
  await saveTargets(db, CUT, '2026-12-01');
  if (rollover) await setRollover(db, rollover, '2026-12-01');
  const food = await createFood(db, { name: 'Plat témoin', basis: 'g', kcal: 100, protein: 5, carbs: 11, fat: 4, fiber: null, sugars: null, salt: null, unit: null });
  for (const [day, grams] of DAYS) {
    const entry = await createEntry(db, { day, time: '12:30', name: `Repas du ${day.slice(8)}` });
    await addFood(db, entry, food, { quantity: grams, unit_label: 'g', unit_amount: 1 });
  }
};

/** Un repas tel que l'appli d'alors l'écrivait : createFood et addFood remplissent des colonnes que le schéma 1 n'a pas. */
async function oldMeal(db: Db, day: string, name: string, grams: number, photo: string | null = null): Promise<void> {
  const { lastId } = await db.run("INSERT INTO entry (day, time, meal, name, photo_file) VALUES (?, '12:00', 'lunch', ?, ?)", [day, name, photo]);
  await db.run("INSERT INTO entry_line (entry_id, position, food_id, name, quantity, kcal, protein, carbs, fat) VALUES (?, 0, 1, 'Plat témoin', ?, 100, 5, 11, 4)", [lastId, grams]);
}

test('D7 D12 D14 S25 une sauvegarde d’avant la revue s’importe : repas, pesées, cible et photo de repas sont là, deux rechargements après ; sa masse grasse est inconnue', async ({ page }) => {
  const file = await oldBackup(async (db) => {
    await saveTargets(db, CUT, '2026-12-01');
    await setRollover(db, 200, '2026-12-01');
    // Sans Ciqual, comme un export : ses propres aliments.
    await db.run("INSERT INTO food (id, source, name, kcal, protein, carbs, fat) VALUES (1, 'personal', 'Plat témoin', 100, 5, 11, 4)");
    for (const [day, grams] of DAYS) await oldMeal(db, day, `Repas du ${day.slice(8)}`, grams);
    await oldMeal(db, TODAY, 'Assiette en photo', 300, PHOTO);
    await weigh(db, '2026-12-01', 82);
    await weigh(db, '2026-12-20', 80.4);
    await leftovers(db);
  });
  await openApp(page, { now, seed: month });
  await plate(page);
  await plus(page).waitFor();
  await importFile(page, file);
  await expect(page.getByText('4 entrées importées')).toBeVisible();
  for (let i = 0; i < 3; i++) {
    const card = button(page, /^Assiette en photo/);
    await expect(card).toBeVisible();
    await expect.soft(page.getByRole('main').locator('img').first(), `ouverture ${i + 1}`).toBeVisible();
    expect.soft(await page.getByRole('main').locator('img').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    expect((await said(page)).filter((line) => WORDS.test(line))).toEqual([]);
    await page.reload();
    await plus(page).waitFor();
  }
  // Le 21 laisse 100, le 22 laisse 261 plafonnés à 200, le 23 laisse 261 plafonnés à 200.
  await expect(page.getByRole('main').getByRole('button', { name: /^1.961 \+.200.report − ?.300$/ })).toBeVisible();
  await toBody(page);
  await expect(page.getByRole('main').getByText(/^80,4\s*kg$/).first()).toBeVisible();
  await expect(page.getByRole('table', { name: 'Poids' }).getByRole('row'), 'ses deux pesées').toHaveCount(3);
  await page.getByRole('radio', { name: 'Masse grasse', exact: true }).check({ force: true });
  await expect(page.getByRole('main')).toContainText(/\?\s%Pas encore mesurée/);
});

test('règle 4, C21 le budget et le report des jours passés ne bougent pas quand on pèse, corrige, supprime', async ({ page }) => {
  await openApp(page, { now, seed: (db) => seedDays(db, 200) });
  const addition = () => page.getByRole('main').getByRole('button', { name: /^1.961/ }).innerText().then(clean);
  const read = async () => {
    const out: string[] = [];
    for (const [name, title] of [[/^mercredi 23/i, /^Hier/], [/^mardi 22/i, /^mardi 22/i]] as const) {
      await button(page, name).first().click();
      await expect(page.getByRole('heading', { level: 1 }), 'le titre arrive avec les repas de son jour').toHaveText(title);
      out.push(await addition());
    }
    return out;
  };
  // 21 : 1 961 − 1 861 = 100 ; 22 : 2 061 − 1 800 = 261, plafonné à 200.
  const before = await read();
  expect(before).toEqual(['1 961 + 200 report − 1 900', '1 961 + 100 report − 1 800']);
  await tab(page, 'Analyse');
  await button(page, 'Peser').click();
  await page.getByRole('textbox', { name: 'Poids du jour' }).fill('79,9');
  await button(page, 'Enregistrer').click();
  await tab(page, 'Accueil');
  expect(await read()).toEqual(before);
});

test('revue : aucun mot de séance, d’eau, de série, de jalon ou de photo de progression, sur aucun écran ni menu', async ({ page }) => {
  test.setTimeout(120_000);
  await openApp(page, { now, seed: async (db) => (await month(db), await leftovers(db)) });
  await plus(page).waitFor();
  const found: string[] = [];
  const look = async (name: string) => {
    await page.waitForTimeout(400);
    for (const line of await said(page)) if (WORDS.test(line)) found.push(`${name} : ${line.slice(0, 120)}`);
  };
  const leave = async () => {
    for (let i = 0; i < 5 && (await page.evaluate(() => !!document.querySelector('[data-base][inert]'))); i++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(450);
    }
  };
  await look('accueil');
  await button(page, /^Page suivante/).click();
  await look('accueil, page 2');
  await button(page, 'Score du jour').click();
  await look('score');
  await leave();
  await plus(page).click();
  await look('ajouter');
  const tiles = await page.getByRole('dialog').locator('[class*=ways]').getByRole('button').allInnerTexts();
  expect.soft(tiles.map(clean)).toEqual(['Photo du plat', 'Code-barres', 'Étiquette', 'Photothèque', 'Décrire']);
  await leave();
  await button(page, /^Plus : Aujourd'hui/).click();
  await look('menu du jour');
  await leave();
  await button(page, /^Plus : Poulet/).first().click();
  await look('menu d’un repas');
  await leave();
  await tab(page, 'Analyse');
  await look('analyse');
  await toBody(page);
  await look('corps');
  await button(page, /^Visé|^Choisir un poids visé/).click();
  await look('pesées');
  await leave();
  await tab(page, 'Réglages');
  await look('réglages');
  for (const name of [/^Cibles/, /^Mon objectif/, /^Mon corps/, /^Sources/, /^Stockage/]) {
    await button(page, name).first().click();
    await look(String(name));
    await leave();
  }
  expect(found).toEqual([]);
});

test('D4 un brouillon de séance ou de jalons ne rouvre rien, et la saisie d’à côté revient', async ({ page }) => {
  const layer = (kind: string, inner: object) => [{ kind, id: 1, ...inner }];
  await openApp(page, {
    now,
    seed: async (db) => {
      await month(db);
      await writeState(db, 'draft.workout', { value: { minutes: 45 }, layers: layer('sheet', { sheet: { name: 'workout' } }), day: TODAY, leftOn: TODAY });
      await writeState(db, 'draft.bodyPhotos', { value: 1, layers: layer('screen', { screen: { name: 'bodyPhotos' } }), day: TODAY, leftOn: TODAY });
    },
  });
  await expect(plus(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await plus(page).click();
  await expect(page.getByRole('searchbox', { name: 'Chercher un aliment' })).toBeVisible();
});

test('J25 deux pages : balayer, le bouton, changer de jour ; le grand chiffre et l’autre page disent le même jour', async ({ page }) => {
  await openApp(page, { now, seed: month });
  const names = page.getByRole('main').getByRole('group');
  await expect(button(page, 'Page suivante : Fibres, sucres et sel')).toBeVisible();
  expect(await names.evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')))).toEqual(expect.arrayContaining(['Calories et macros', 'Fibres, sucres et sel']));
  await button(page, /^Page suivante/).click();
  await expect(button(page, 'Page suivante : Calories et macros')).toBeVisible();
  await button(page, /^mercredi 23/i).first().click();
  await expect(button(page, 'Page suivante : Calories et macros'), 'la page reste').toBeVisible();
  await button(page, /^Page suivante/).click();
  await expect(button(page, 'Page suivante : Fibres, sucres et sel')).toBeVisible();
});

test('S1 à une date passée, puis déplacée sur une autre pesée, supprimée, tout s’annule ; l’accueil ne change pas', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await seedDays(db), await weigh(db, '2026-12-20', 80), await weigh(db, '2026-12-10', 81)) });
  await toBody(page);
  await button(page, /^Visé|^Choisir un poids visé/).click();
  const rows = () => pesees(page).getByRole('listitem').filter({ hasText: /décembre/ }).allInnerTexts().then((all) => all.map(clean));
  await button(page, /^Dimanche 20 décembre/).click();
  await page.getByRole('textbox', { name: 'Poids', exact: true }).fill('79.5');
  await button(page, /^Date, /).click();
  await button(page, /jeudi 10 décembre/).click();
  await button(page, 'Enregistrer').click();
  await expect.poll(rows).toEqual([expect.stringMatching(/^Jeudi 10 décembre .*79,5/)]);
  await button(page, 'Annuler').click();
  await expect.poll(async () => (await rows()).length).toBe(2);
  expect((await rows())[1]).toMatch(/Jeudi 10 décembre .*81/);
  for (const bad of ['29,9', '301', '0', '']) {
    await button(page, /^Dimanche 20 décembre/).click();
    await page.getByRole('textbox', { name: 'Poids', exact: true }).fill(bad);
    await expect.soft(button(page, 'Enregistrer'), `« ${bad} »`).toBeDisabled();
    await button(page, 'Fermer').click();
  }
  await page.reload();
  await toBody(page);
  await expect(page.getByRole('main').getByText(/^80\s*kg$|^80,0\s*kg$/).first()).toBeVisible();
});

test('S2 sans aucune pesée, Analyse ne parle pas d’« encore une » : il en faut deux', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await toBody(page);
  await expect(page.getByRole('main')).toContainText('Pas encore de pesée');
  await expect(page.getByText('Encore une pesée pour tracer la courbe.')).toHaveCount(0);
});

test('A16 premier lancement : le plan ne dit pas qu’une phrase demande une clé', async ({ page }) => {
  await openApp(page, { now, welcome: true });
  const next = () => button(page, 'Continuer').click();
  const pick = (name: RegExp) => page.getByRole('radio', { name }).check();
  await next();
  await pick(/^Homme/);
  await next();
  await page.getByLabel('Date de naissance').fill('1996-06-15');
  await next();
  await page.getByRole('textbox', { name: 'Taille' }).fill('180');
  await page.getByRole('textbox', { name: 'Poids' }).fill('80');
  await next();
  await pick(/^Plutôt assise/);
  await next();
  await next();
  await pick(/^Sèche −/);
  await next();
  await next();
  await expect(button(page, 'Commencer')).toBeVisible();
  await checkScreen(page, 'suivi-plan');
  expect((await said(page)).filter((line) => /^Photo et phrase|demandent une clé/.test(line))).toEqual([]);
});

test('visuel : les écrans du suivi, pleins', async ({ page }) => {
  test.setTimeout(90_000);
  await openApp(page, { now, seed: month });
  await plate(page);
  await plus(page).waitFor();
  await page.waitForTimeout(800);
  await checkScreen(page, 'suivi-accueil');
  await button(page, /^Page suivante/).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: '.captures/suivi-accueil2-390-100.png' });
  await tab(page, 'Analyse');
  await page.waitForTimeout(500);
  await page.screenshot({ path: '.captures/suivi-progres-haut-390-100.png' });
  await page.setViewportSize({ width: 390, height: 1900 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: '.captures/suivi-progres-long-390-100.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await plus(page).click();
  await checkScreen(page, 'suivi-ajouter');
});

test('D4 une pesée tapée, l’appli fermée avant « Enregistrer », se retrouve', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => await weigh(db, '2026-12-20', 80) });
  await toBody(page);
  await button(page, 'Choisir un poids visé').click();
  await button(page, 'Ajouter une pesée').click();
  await page.getByRole('textbox', { name: 'Poids', exact: true }).fill('78,4');
  await page.waitForTimeout(500);
  await page.reload();
  await page.locator('nav').waitFor();
  await page.waitForTimeout(500);
  await expect(page.getByRole('textbox', { name: 'Poids', exact: true })).toHaveValue('78,4');
});

test('S1 un double toucher sur « Enregistrer » ou « Peser » ne note qu’une pesée et n’ouvre rien d’autre', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await weigh(db, '2026-12-20', 80), await weigh(db, '2026-12-19', 80.2)) });
  /** Du doigt : deux touchers au même point, à 120 ms. */
  const doubleTap = async (name: string) => {
    const { x, y, width, height } = (await button(page, name).boundingBox())!;
    for (const wait of [120, 0]) {
      await page.touchscreen.tap(x + width / 2, y + height / 2);
      await page.waitForTimeout(wait);
    }
  };
  await tab(page, 'Analyse');
  await doubleTap('Peser');
  await page.getByRole('textbox', { name: 'Poids du jour' }).fill('79,9');
  await doubleTap('Enregistrer');
  await page.waitForTimeout(600);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page, 'Annuler').click();
  await toBody(page);
  await button(page, 'Choisir un poids visé').click();
  await expect(pesees(page).getByRole('list', { name: 'Décembre 2026' }).getByRole('listitem')).toHaveCount(2);
});
