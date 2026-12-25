import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { AiFridge } from '../src/core/ai.ts';
import type { Db } from '../src/db/db.ts';
import { openNode } from '../src/db/node.ts';
import { writeState } from '../src/db/state.ts';
import { FRIDGE_SCAN, putInStock, type FridgeScan, type StockItem } from '../src/db/stock.ts';
import { databaseFile, openApp } from './app.ts';
import { fakeClaude, lostNetwork } from './claude.ts';
import { checkScreen } from './ecran.ts';

/** Le frigo, de la photo aux recettes (F1 à F8). La photo est celle des maquettes ; réduite, elle fait 794 × 1 344 pixels. */
const now = '2026-12-25T18:30';
const PHOTO = 'doc/specs/v2/maquettes/images/frigo.jpg';
const seed = async () => {};
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const screen = (page: Page, name = 'Mon frigo') => page.getByRole('region', { name, exact: true });

type Box = AiFridge['aliments'][number]['boite'];
const at = (x1: number, y1: number, x2: number, y2: number): Box => ({ x1, y1, x2, y2 });
const seen = (nom: string, boite: Box, more: Partial<AiFridge['aliments'][number]> = {}): AiFridge['aliments'][number] => ({
  ...{ nom, termes: [], alternatives: [], marque: '', photo: 1, boite },
  ...more,
});
const answer = (...aliments: AiFridge['aliments']): AiFridge => ({ statut: 'ok', message: '', aliments });
/** Ce que Claude voit sur la photo des maquettes. */
const SEEN = answer(
  seen('épinard', at(12, 519, 326, 884)),
  seen('chou rouge', at(373, -12, 674, 161)),
  seen('poivron rouge', at(31, 20, 450, 183), { alternatives: ['piment'] }),
  seen('tomate', at(648, 0, 800, 122)),
  seen('laitue', at(326, 480, 690, 896)),
  seen('orange', at(383, 1058, 586, 1258)),
  seen('citron', at(51, 1212, 183, 1344)),
  seen('pomme', at(300, 300, 200, 200)),
  seen('œuf', at(0, 0, 0, 0)),
);

async function openFridge(page: Page): Promise<void> {
  await page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
  await page.getByRole('button', { name: /^Scanner mon frigo/ }).click();
  await expect(screen(page)).toBeVisible();
}
/** Toucher le bouton, déclencher, « Utiliser la photo ». Rend ce que le champ demande à iOS. */
async function shoot(page: Page, name: string, file: string | Buffer = PHOTO): Promise<string | null> {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, name).click()]);
  const capture = await chooser.element().getAttribute('capture');
  await chooser.setFiles(typeof file === 'string' ? file : { name: 'frigo.jpg', mimeType: 'image/jpeg', buffer: file });
  return capture;
}
const images = (body: Record<string, unknown>) =>
  (body.messages as { content: { type: string }[] }[])[0]!.content.filter(({ type }) => type === 'image').length;

const item = (place: StockItem['place'], key: string, more: Partial<StockItem> = {}): StockItem => ({
  ...{ place, key, name: key.charAt(0).toUpperCase() + key.slice(1), food_id: null, seen_on: place === 'fridge' ? '2026-12-25' : null },
  ...more,
});

test('F1 F2 F3 I20 la photo part seule, Claude nomme et cadre, l’appli donne les calories', async ({ page }) => {
  let release = () => {};
  const calls = await fakeClaude(page, () => new Promise((resolve) => (release = () => resolve(SEEN))));
  await openApp(page, { now, seed, library: true });
  await openFridge(page);
  await checkScreen(page, 'frigo-vide');
  expect(await shoot(page, 'Photographier')).toBe('environment');
  await expect(screen(page).getByRole('status')).toHaveText('Claude regarde ton frigo…');
  await expect.poll(() => calls.length).toBe(1);
  await checkScreen(page, 'frigo-lecture');
  expect([images(calls[0]!.body), calls[0]!.text, calls[0]!.model]).toEqual([1, '', 'claude-sonnet-5-6']); // « Photo, frigo et étiquette » (I2)
  release();
  await expect(page.getByRole('heading', { name: '9 aliments reconnus' })).toBeVisible();
  // La pomme et l'œuf ont un cadre retourné ou vide : dans la liste, pas sur la photo.
  const photo = page.getByRole('group', { name: 'Photo du frigo' });
  await expect(photo.getByRole('button')).toHaveCount(7);
  await expect(photo.getByRole('button', { name: 'Poivron rouge, 34 kilocalories pour 100 grammes' })).toBeVisible();
  await checkScreen(page, 'frigo-cadres');
});

/** Un scan déjà lu : la photo des maquettes telle quelle, 1 014 × 1 716 pixels. */
const STORED = { file: 'frigo.jpg', width: 1014, height: 1716, state: 'done' } as const;
const PHOTOS = { 'frigo.jpg': readFileSync(PHOTO) };
const saw = (key: string, box: FridgeScan['seen'][number]['box'], more: Partial<FridgeScan['seen'][number]> = {}): FridgeScan['seen'][number] => {
  const name = key.charAt(0).toUpperCase() + key.slice(1);
  return { ...{ key, name, food_id: null, photo: 0, box, said: key, brand: '', others: [] }, ...more };
};
/** La base d'un frigo déjà photographié, sous le nom de ses aliments. */
const scanned = (seen: FridgeScan['seen'], { day = '2026-12-25', ...more }: Partial<FridgeScan> = {}) => async (db: Db) => {
  await writeState(db, FRIDGE_SCAN, { day, photos: [STORED], seen, ...more } satisfies FridgeScan);
  await putInStock(db, seen.map(({ key, name }) => item('fridge', key, { name, seen_on: day })));
};
const photo = (page: Page) => page.getByRole('group', { name: 'Photo du frigo' });

test('F1 « Scanner mon frigo » ouvre l’appareil photo dans le même geste, tant qu’il n’y a pas de scan', async ({ page }) => {
  await fakeClaude(page, () => SEEN);
  await openApp(page, { now, seed, library: true });
  await page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
  await expect(page.getByRole('heading', { name: 'Selon ton envie' })).toBeVisible(); // le lancement est fini
  const scan = page.getByRole('button', { name: /^Scanner mon frigo/ });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), scan.click()]);
  expect(await chooser.element().getAttribute('capture')).toBe('environment');
  await chooser.setFiles(PHOTO);
  await expect(page.getByRole('heading', { name: '9 aliments reconnus' })).toBeVisible();
  // Le scan est là : c'est lui qu'on retrouve.
  let asked = 0;
  page.on('filechooser', () => asked++);
  await button(page, 'Fermer').click();
  await scan.click();
  await expect(page.getByRole('heading', { name: '9 aliments reconnus' })).toBeVisible();
  expect(asked).toBe(0);
});

test('F1 « + » ajoute une photo, qui part seule et complète la liste ; quatre au plus', async ({ page }) => {
  const calls = await fakeClaude(page, (_, index) => answer(seen(['tomate', 'œuf', 'beurre', 'citron', 'pomme'][index]!, at(100, 100, 400, 400))));
  await openApp(page, { now, seed, library: true });
  await openFridge(page);
  await shoot(page, 'Photothèque');
  await expect(page.getByRole('heading', { name: '1 aliment reconnu' })).toBeVisible();
  for (const [i, found] of ['2 aliments reconnus', '3 aliments reconnus', '4 aliments reconnus'].entries()) {
    expect(await shoot(page, 'Ajouter une photo')).toBe('environment');
    await expect(page.getByRole('heading', { name: found })).toBeVisible();
    // La nouvelle est à l'écran, avec son cadre à elle.
    await expect(page.getByRole('group', { name: `Photo ${i + 2} sur ${i + 2}` })).toBeInViewport({ ratio: 0.5 });
  }
  expect(calls.map(({ body }) => images(body))).toEqual([1, 1, 1, 1]);
  await expect(button(page, 'Ajouter une photo')).toHaveCount(0);
  await button(page, 'Photo suivante : 1 sur 4').click();
  await expect(page.getByRole('group', { name: 'Photo 1 sur 4' }).getByRole('button', { name: /^Tomate/ })).toBeInViewport();
  await checkScreen(page, 'frigo-quatre-photos');
  // La liste est pleine : l'appareil photo recommence un scan, et l'ancien contenu s'en va.
  await shoot(page, 'Reprendre une photo');
  await expect(page.getByRole('heading', { name: '1 aliment reconnu' })).toBeVisible();
});

test('F3 trente aliments : quatre étiquettes complètes au plus, aucune sur une autre ni sous un bouton', async ({ page }) => {
  const crowd = Array.from({ length: 30 }, (_, i) => {
    const [x, y] = [((i * 397) % 860) + 10, ((i * 631) % 1500) + 20];
    return saw(`aliment ${i}`, at(x, y, x + 60 + ((i * 53) % 180), y + 60 + ((i * 71) % 180)));
  });
  await fakeClaude(page, () => SEEN); // avec une clé, « + » est là aussi
  await openApp(page, { now, seed: scanned(crowd), photos: PHOTOS });
  await openFridge(page);
  await expect(photo(page).getByRole('button')).toHaveCount(30);
  for (const [width, text] of [[390, 100], [320, 200]] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate((size) => (document.documentElement.style.fontSize = size), `${(17 * text) / 100}px`);
    await expect(photo(page).locator('[data-label]').first()).toBeAttached();
    await page.waitForTimeout(100); // la mise en page suit la taille du texte
    const found = await photo(page).evaluate((element) => {
      const rects = (selector: string, root: ParentNode = element) => [...root.querySelectorAll(selector)].map((one) => one.getBoundingClientRect());
      const over = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      const labels = rects('[data-label] > span');
      const buttons = rects('header button', element.closest('section')!);
      return {
        labels: labels.length,
        full: element.querySelectorAll('[data-label] small').length,
        together: labels.filter((a, i) => labels.some((b, j) => i < j && over(a, b)) || buttons.some((b) => over(a, b))).length,
        buttons: buttons.length,
      };
    });
    expect([found.together, found.buttons], `${width} px, ${text} %`).toEqual([0, 2]);
    expect(found.full).toBeLessThanOrEqual(4);
    expect(found.labels).toBeGreaterThan(text === 100 ? 12 : 1);
  }
});

test('F3 toucher un cadre ouvre l’aliment : retiré, il quitte la photo et la liste, et « Annuler » le rend', async ({ page }) => {
  await openApp(page, { now, seed: scanned([saw('poivron', at(39, 25, 575, 233)), saw('laitue', at(416, 612, 881, 1144))]), photos: PHOTOS });
  await openFridge(page);
  await photo(page).getByRole('button', { name: /^Poivron/ }).click();
  await expect(page.getByRole('dialog', { name: 'Poivron, ?\u00a0kcal pour 100\u00a0g' })).toBeVisible();
  await checkScreen(page, 'frigo-aliment');
  await button(page, 'Retirer').click();
  await expect(page.getByRole('heading', { name: '1 aliment reconnu' })).toBeVisible();
  await expect(photo(page).getByRole('button')).toHaveCount(1);
  await button(page, 'Annuler').click();
  await expect(photo(page).getByRole('button')).toHaveCount(2);
});

test('F4 I10 un cadre corrigé change de nom, et la photo suivante s’en souvient', async ({ page }) => {
  const calls = await fakeClaude(page, () => answer(seen('concombre', at(100, 300, 600, 700), { alternatives: ['courgette'] })));
  await openApp(page, { now, seed, library: true });
  await openFridge(page);
  await shoot(page, 'Photographier');
  await photo(page).getByRole('button', { name: /^Concombre/ }).click();
  await button(page, 'Corriger').last().click();
  await expect(screen(page, 'Dans mon frigo').getByRole('heading', { name: 'Corriger : Concombre' })).toBeVisible();
  await expect(page.getByLabel('Chercher un aliment')).toBeFocused();
  await button(page, 'courgette').click(); // ce que Claude pensait aussi
  await expect(page.getByRole('button', { name: /^Mettre “courgette”/ })).toBeVisible();
  await checkScreen(page, 'frigo-corriger');
  await page.getByRole('button', { name: /^Courgette, chair et peau, crue/ }).click();
  // Venu de la photo, on y revient.
  await expect(photo(page).getByRole('button', { name: /^Courgette, 17 kilocalories/ })).toBeVisible();
  await page.clock.setFixedTime('2026-12-26T09:00');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await shoot(page, 'Reprendre une photo');
  await expect.poll(() => calls.length).toBe(2);
  await expect(photo(page).getByRole('button', { name: /^Courgette, 17 kilocalories/ })).toBeVisible();
});

test('F4 « Dans mon frigo » : × et « Annuler », un aliment cherché, un autre que la base n’a pas', async ({ page }) => {
  await openApp(page, { now, seed: scanned([saw('épinard', at(12, 519, 326, 884)), saw('œuf', null)]), photos: PHOTOS, library: true });
  await openFridge(page);
  await button(page, 'Corriger').click();
  const list = page.getByRole('list', { name: 'Dans mon frigo' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  // Les boutons posés sur la photo restent dessous : c'est « Retour » qu'on voit et qu'on touche.
  const onTop = await button(page, 'Retour').evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const hit = document.elementsFromPoint(left + width / 2, top + height / 2)[0]!;
    return element.contains(hit);
  });
  expect(onTop).toBe(true);
  await expect(page.getByText('Calories pour 100\u00a0g')).toBeVisible();
  await expect(page.getByText("Vu aujourd'hui", { exact: true })).toBeVisible();
  await button(page, 'Retirer Œuf').click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await button(page, 'Annuler').click();
  await expect(list.getByRole('listitem')).toHaveCount(2);

  await button(page, 'Ajouter un aliment').click();
  const field = page.getByLabel('Chercher un aliment');
  await expect(field).toBeFocused();
  await field.fill('carot');
  await checkScreen(page, 'frigo-chercher');
  await page.getByRole('button', { name: /^Carotte, crue/ }).click();
  await expect(list.getByRole('button', { name: 'Carotte, 30 kilocalories pour 100 grammes' })).toBeVisible();
  await expect(field).toHaveValue('');
  await field.fill('kimchi');
  await page.getByRole('button', { name: /^Ajouter “kimchi”/ }).click();
  await expect(list.getByRole('button', { name: 'Kimchi, calories inconnues' })).toBeVisible();
  await field.fill('oeuf');
  await page.getByRole('button', { name: /^Oeuf cru/ }).first().click();
  await expect(page.getByText('Déjà là : Œuf')).toBeVisible();
  await button(page, 'Fermer la recherche').click();
  await expect(list.getByRole('listitem')).toHaveCount(4);
  await checkScreen(page, 'frigo-liste');
});

test('F4 « Reprendre une photo » depuis la liste : un autre scan, et l’ancien contenu s’en va', async ({ page }) => {
  await fakeClaude(page, () => answer(seen('beurre', at(100, 100, 400, 400))));
  await openApp(page, { now, seed: scanned([saw('épinard', null), saw('œuf', null)]), photos: PHOTOS, library: true });
  await openFridge(page);
  await button(page, 'Corriger').click();
  await shoot(page, 'Reprendre une photo');
  await expect(screen(page, 'Dans mon frigo')).toBeHidden();
  await expect(page.getByRole('heading', { name: '1 aliment reconnu' })).toBeVisible();
  await button(page, 'Corriger').click();
  await expect(page.getByRole('list', { name: 'Dans mon frigo' }).getByRole('button', { name: /^Beurre/ })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Dans mon frigo' }).getByRole('listitem')).toHaveCount(1);
});

test('F4 six jours après, la liste se met en doute ; « Oui » la remet au jour', async ({ page }) => {
  await openApp(page, { now, seed: scanned([saw('épinard', null)], { day: '2026-12-20' }), photos: PHOTOS });
  await openFridge(page);
  await button(page, 'Corriger').click();
  await expect(page.getByText('Vu il y a 5 jours')).toBeVisible();
  await expect(page.getByText('Toujours bon ?')).toHaveCount(0);
  await page.clock.setFixedTime('2026-12-26T09:00');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Vu il y a 6 jours. Toujours bon ?')).toBeVisible();
  await checkScreen(page, 'frigo-vieux');
  await button(page, 'Oui').click();
  await expect(page.getByText('Toujours bon ?')).toHaveCount(0);
  await expect(page.getByText("Vu aujourd'hui")).toBeVisible();
});

test('F5 les placards sont pleins au départ, sans sel, poivre ni eau ; vidés, ils le restent', async ({ page }) => {
  await openApp(page, { now, seed, library: true });
  await openFridge(page);
  await button(page, 'Ajouter un aliment').click();
  const cupboards = page.getByRole('region', { name: 'Toujours dans mes placards' });
  // Les plus cuisinés d'abord ; les autres, à un toucher.
  await expect(cupboards.getByRole('button', { name: /^Retirer/ })).toHaveCount(12);
  await expect(button(page, "Retirer Huile d'olive des placards")).toBeVisible();
  await cupboards.getByRole('button', { name: /^Voir les \d+ autres$/ }).click();
  const names = await cupboards.getByRole('button', { name: /^Retirer/ }).allInnerTexts();
  expect(names.length).toBeGreaterThan(80);
  expect(new Set(names).size).toBe(names.length);
  for (const name of ['Sel', 'Poivre', 'Eau']) expect(names).not.toContain(name);
  await button(page, 'Retirer Riz des placards').click();
  await button(page, 'Annuler').click();
  await expect(button(page, 'Retirer Riz des placards')).toBeVisible();
  await button(page, 'Retirer Riz des placards').click();
  await expect(button(page, 'Retirer Riz des placards')).toHaveCount(0);
  await button(page, 'Ajouter un aliment aux placards').click();
  await page.getByLabel('Chercher un aliment').fill('sriracha');
  await page.getByRole('button', { name: /^Ajouter “sriracha”/ }).click();
  await expect(button(page, 'Retirer Sriracha des placards')).toBeVisible();
  await page.reload();
  await openFridge(page);
  await button(page, 'Ajouter un aliment').click();
  await cupboards.getByRole('button', { name: /^Voir les \d+ autres$/ }).click();
  await expect(button(page, 'Retirer Riz des placards')).toHaveCount(0);
  await expect(button(page, 'Retirer Sriracha des placards')).toBeVisible();
});

test('F6 F7 « Avec mon frigo » : tout est là, puis une ou deux choses, nommées ; les filtres valent aussi', async ({ page }) => {
  const cupboard = ["huile d'olive", 'ail', 'oignon', 'farine', 'sucre', 'quinoa'].map((key) => item('cupboard', key));
  await openApp(page, {
    ...{ now, library: true },
    seed: async (db) => {
      await scanned([saw('tomate', null), saw('œuf', null), saw('poivron', null), saw('beurre', null)])(db);
      await writeState(db, 'cupboard.filled', true);
      await putInStock(db, cupboard);
    },
    photos: PHOTOS,
  });
  await openFridge(page);
  await button(page, 'Voir les recettes possibles').click();
  const [ready, nearly] = ['Tout est là', 'Il manque 1 ou 2 choses'].map((title) => page.locator('section', { has: page.getByRole('heading', { name: title }) }).last());
  await expect(ready!.getByText('placards compris')).toBeVisible();
  // 53222 : œufs, tomates, poivron du frigo ; oignon, ail, huile des placards. Trois aliments du frigo : elle passe devant.
  const first = ready!.getByRole('listitem').first();
  await expect(first).toContainText('+ 3 du placard');
  await expect(first.getByRole('button')).toHaveAccessibleName(/avec .*œuf.*, 3 du placard$/i);
  await expect(nearly!.getByText(/^Manque : /).first()).toBeVisible();
  for (const text of await nearly!.getByText(/^Manque : /).allInnerTexts()) expect(text.split(', ').length).toBeLessThanOrEqual(2);
  await checkScreen(page, 'frigo-recettes');
  const all = await page.getByRole('listitem').count();

  // Un filtre de la feuille vaut ici, et son bouton dit combien il en laisse ; toucher une carte ouvre sa recette.
  await button(page, 'Filtres').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Riche en fibres' }).click();
  const see = page.getByRole('dialog').getByRole('button', { name: /^Voir \d+ recettes?$/ });
  const left = parseInt((await see.innerText()).replace(/\D+/, ''));
  await see.click();
  await expect(screen(page, 'Avec mon frigo')).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(left);
  expect(left).toBeLessThan(all);
  await page.getByRole('listitem').first().getByRole('button').click();
  await expect(screen(page, 'Avec mon frigo')).toBeHidden();
});

test('F7 « Low FODMAP strict » : c’est la version adaptée qui se juge ; l’ail retiré ne manque plus', async ({ page }) => {
  await openApp(page, {
    ...{ now, library: true, photos: PHOTOS },
    seed: async (db) => {
      await scanned(['poulet', 'tomate', 'feta', 'citron'].map((key) => saw(key, null)))(db);
      await writeState(db, 'cupboard.filled', true);
      await putInStock(db, ['quinoa', "huile d'olive"].map((key) => item('cupboard', key)));
    },
  });
  await openFridge(page);
  await button(page, 'Voir les recettes possibles').click();
  const salad = page.getByRole('listitem').filter({ hasText: 'quinoa' }).first();
  await expect(salad).toContainText('Manque : ail');
  await button(page, 'Filtres').click();
  await page.getByRole('switch', { name: 'Low FODMAP strict' }).click();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Tout est là' })).toBeVisible();
  await expect(salad).toContainText('Sans ail');
  await expect(salad).toContainText('Low FODMAP adaptée');
  await expect(salad).toContainText('+ 2 du placard');
  await expect(salad).not.toContainText('Manque');
});

test('F6 rien de faisable : compléter ses placards, ou enlever les filtres', async ({ page }) => {
  await openApp(page, {
    ...{ now, library: true, photos: PHOTOS },
    seed: async (db) => {
      await scanned([saw('œuf', null)])(db); // l'omelette seule : il y manque le beurre et la ciboulette
      await writeState(db, 'cupboard.filled', true);
    },
  });
  await openFridge(page);
  await button(page, 'Voir les recettes possibles').click();
  await expect(page.getByText(/^Manque : beurre, ciboulette$/)).toBeVisible();
  const nothing = page.getByText('Rien de faisable avec ça.');
  const fishOnly = async () => {
    await button(page, 'Filtres').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Poisson' }).click();
    await page.goBack();
    await expect(nothing).toBeVisible();
  };
  await fishOnly();
  await checkScreen(page, 'frigo-rien');
  await button(page, 'Enlever les filtres').click();
  await expect(nothing).toBeHidden();
  await fishOnly();
  await button(page, 'Compléter mes placards').click();
  await expect(screen(page, 'Dans mon frigo').getByRole('heading', { name: 'Ajouter à mes placards' })).toBeVisible();
  await expect(page.getByLabel('Chercher un aliment')).toBeFocused();
});

test('F8 le réseau tombe pendant la lecture : la photo attend, survit à une fermeture, et reprend seule', async ({ page }) => {
  const calls = await fakeClaude(page, () => SEEN);
  const networkBack = await lostNetwork(page);
  await openApp(page, { now, seed, library: true });
  await openFridge(page);
  await shoot(page, 'Photographier');
  await expect(screen(page).getByRole('status')).toContainText('En attente du réseau');
  await checkScreen(page, 'frigo-attente');
  await page.reload();
  await openFridge(page);
  await expect(screen(page).getByRole('status')).toContainText('En attente du réseau');
  expect(calls).toHaveLength(0);
  await networkBack();
  await expect(page.getByRole('heading', { name: '9 aliments reconnus' })).toBeVisible();
  // Lue, elle ne repart plus.
  await page.reload();
  await openFridge(page);
  await expect(page.getByRole('heading', { name: '9 aliments reconnus' })).toBeVisible();
  expect(calls).toHaveLength(1);
});

test('F8 au lancement, la photo laissée en route repart sans qu’on ouvre le frigo', async ({ page }) => {
  const calls = await fakeClaude(page, () => SEEN);
  await openApp(page, {
    ...{ now, library: true, photos: PHOTOS },
    seed: (db) => writeState(db, FRIDGE_SCAN, { day: '2026-12-25', photos: [{ ...STORED, state: 'running' }], seen: [] } satisfies FridgeScan),
  });
  await expect.poll(() => calls.length).toBe(1);
});

test('F5 R20 « Faisable avec mon frigo » compte les placards sans qu’on ait jamais ouvert le frigo', async ({ page }) => {
  await openApp(page, { now, library: true, seed: (db) => putInStock(db, ['tomate', 'œuf', 'poivron'].map((key) => item('fridge', key))) });
  await page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
  await page.getByRole('main').getByRole('button', { name: /^Filtres/ }).click();
  await page.getByRole('switch', { name: 'Faisable avec mon frigo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Voir \d+ recettes?$/ }).click();
  // Il y faut aussi de l'oignon, de l'ail et de l'huile.
  await expect(page.getByRole('button', { name: /^Shakshouka/ })).toBeVisible();
});

test('F5 D7 une sauvegarde d’avant les placards les reçoit pleins, dès son import', async ({ page }) => {
  await openApp(page, { now, seed, library: true });
  await page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
  await expect(page.getByRole('heading', { name: 'Selon ton envie' })).toBeVisible(); // la bibliothèque est lue : ce qu'un import change ensuite se voit
  await page.getByRole('navigation').getByRole('button', { name: 'Réglages' }).click();
  const old = await databaseFile((db) => putInStock(db, ['tomate', 'œuf', 'poivron'].map((key) => item('fridge', key))));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Importer').click()]);
  await chooser.setFiles({ name: 'ancienne.db', mimeType: 'application/octet-stream', buffer: old });
  await button(page, 'Remplacer').click();
  await expect(page.getByText(/importée?s?$/)).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
  await page.getByRole('main').getByRole('button', { name: /^Filtres/ }).click();
  await page.getByRole('switch', { name: 'Faisable avec mon frigo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Voir \d+ recettes?$/ }).click();
  await expect(page.getByRole('button', { name: /^Shakshouka/ })).toBeVisible();
});

test('F8 sans clé, la liste se compose à la main, et les recettes faisables marchent', async ({ page }) => {
  await fakeClaude(page, () => SEEN, { key: null });
  await openApp(page, { now, seed, library: true });
  await openFridge(page);
  await expect(page.getByText('Sans Claude, compose ta liste.')).toBeVisible();
  await expect(button(page, 'Photographier')).toHaveCount(0);
  await checkScreen(page, 'frigo-sans-cle');
  await button(page, 'Ajouter un aliment').click();
  const field = page.getByLabel('Chercher un aliment');
  for (const name of ['tomate', 'oeuf', 'poivron']) {
    await field.fill(name);
    await page.getByRole('list').getByRole('button', { name: new RegExp(`^${name}`, 'i') }).first().click();
    await expect(field).toHaveValue('');
  }
  // Même ajoutés pendant que l'appli finit de s'ouvrir, ils prennent le nom et la clé des recettes : « Oeuf » devient « Œuf ».
  const list = page.getByRole('list', { name: 'Dans mon frigo' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(list.getByRole('button', { name: /^Œuf, 140 kilocalories/ })).toBeVisible();
  await expect(button(page, 'Reprendre une photo')).toHaveCount(0);
  await button(page, 'Fermer la recherche').click();
  await button(page, 'Voir les recettes possibles').click();
  await expect(page.getByRole('heading', { name: 'Tout est là' })).toBeVisible();
});

test('F2 rien reconnu : le message de Claude, « Reprendre une photo », « Ajouter un aliment »', async ({ page }) => {
  const replies = [
    { statut: 'aucun_aliment', message: 'Je ne vois que des boîtes fermées.', aliments: [] },
    { statut: 'illisible', message: '', aliments: [] },
    { fail: { status: 401 } },
    SEEN,
  ];
  await fakeClaude(page, (_, index) => replies[index]!);
  await openApp(page, { now, seed, library: true });
  await openFridge(page);
  await shoot(page, 'Photographier');
  await expect(page.getByText('Je ne vois que des boîtes fermées.')).toBeVisible();
  await expect(button(page, 'Ajouter un aliment')).toBeVisible();
  await checkScreen(page, 'frigo-rien-reconnu');
  await shoot(page, 'Reprendre une photo');
  await expect(page.getByText('Rien reconnu sur cette photo.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Photo du frigo' })).toHaveCount(1);
  await shoot(page, 'Reprendre une photo');
  await expect(page.getByText('Clé refusée.')).toBeVisible();
  await checkScreen(page, 'frigo-erreur');
  await button(page, 'Réessayer').click();
  await expect(page.getByRole('heading', { name: '9 aliments reconnus' })).toBeVisible();
});

test('D17 D7 la sauvegarde emporte le frigo et les placards, jamais une photo, et tout revient à l’import', async ({ page }, info) => {
  await page.addInitScript(() => (navigator.canShare = () => false));
  await openApp(page, {
    ...{ now, library: true, photos: PHOTOS },
    seed: async (db) => {
      await scanned([saw('épinard', at(12, 519, 326, 884)), saw('œuf', null)])(db);
      await putInStock(db, [item('cupboard', 'riz')]);
    },
  });
  const settings = () => page.getByRole('navigation').getByRole('button', { name: 'Réglages' }).click();
  await settings();
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Exporter').click()]);
  const path = info.outputPath('frigo.db');
  await download.saveAs(path);
  const bytes = readFileSync(path);
  // Ni les octets de la photo, ni aucune image.
  expect(bytes.includes(PHOTOS['frigo.jpg'].subarray(0, 64))).toBe(false);
  for (const mark of [Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('JFIF'), Buffer.from('/9j/')]) expect(bytes.includes(mark)).toBe(false);
  const db = openNode(path);
  expect(await db.all("SELECT key FROM stock WHERE place = 'fridge' ORDER BY key")).toEqual([{ key: 'épinard' }, { key: 'œuf' }]);
  expect((await db.all("SELECT 1 FROM stock WHERE place = 'cupboard' AND key = 'riz'")).length).toBe(1);
  await db.close();

  await openFridge(page);
  await button(page, 'Corriger').click();
  await button(page, 'Retirer Œuf').click();
  await expect(page.getByRole('list', { name: 'Dans mon frigo' }).getByRole('listitem')).toHaveCount(1);
  await page.goBack();
  await page.goBack();
  await settings();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Importer').click()]);
  await chooser.setFiles(path);
  await button(page, 'Remplacer').click();
  await expect(page.getByText(/importée$/)).toBeVisible();
  await openFridge(page);
  await expect(page.getByRole('heading', { name: '2 aliments reconnus' })).toBeVisible();
  await expect(photo(page).getByRole('button', { name: /^Épinard/ })).toBeVisible();
});
