import { deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { loadLibrary, openApp, plus, reopen } from './app.ts';
import { openDay } from './maquette.ts';

/** Les images des aliments et des repas (A19, D15, J27) : d'où elles viennent, ce qui prend leur place, et ce que l'iPhone en garde. */
const DAY = '2026-12-25';
const now = `${DAY}T13:00`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name }).click();
const card = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name: new RegExp(`^${name}`) });
const picture = (page: Page, name: string) => card(page, name).locator('span').first();

/** Un PNG d'une couleur, sans bibliothèque : en-tête, pixels, fin. */
function png(width: number, height: number): Buffer {
  const crcOf = (bytes: Buffer) => {
    let crc = ~0;
    for (const byte of bytes) for (let bit = 0, x = (crc ^= byte); bit < 8; bit++) crc = x = x & 1 ? (x >>> 1) ^ 0xedb88320 : x >>> 1;
    return ~crc >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [size, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    crc.writeUInt32BE(crcOf(body));
    return Buffer.concat([size, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2], 8); // huit bits, rouge vert bleu
  const row = Buffer.concat([Buffer.alloc(1), Buffer.alloc(width * 3, 0xa0)]);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array(height).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}
const headers = { 'access-control-allow-origin': '*' };

/** Ce que répond TheMealDB pour un aliment ; rend les noms demandés, dans l'ordre. */
async function serve(page: Page, answer: (name: string) => 'image' | 'absente' | 'abîmée' | 'coupée' | Promise<'image'>): Promise<string[]> {
  const asked: string[] = [];
  await page.route('https://www.themealdb.com/images/ingredients/*', async (route) => {
    const name = decodeURIComponent(route.request().url()).match(/([^/]+)-small\.png$/)![1]!;
    asked.push(name);
    const kind = await answer(name);
    if (kind === 'coupée') return route.abort();
    if (kind === 'absente') return route.fulfill({ status: 404, headers, body: 'Not found' });
    return route.fulfill({ headers, body: kind === 'image' ? png(200, 200) : Buffer.from('<html>portail</html>') });
  });
  return asked;
}

const ciqual = async (db: Db, code: string) => (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [code]))!.id;
/** Un repas d'un aliment par code. */
const meals = (...codes: string[]) => async (db: Db) => {
  for (const [i, code] of codes.entries())
    await addFood(db, await createEntry(db, { day: DAY, time: `12:${10 + i}` }), await ciqual(db, code), { quantity: 150, unit_label: 'g', unit_amount: 1 });
};
const APPLE = '13039';
const ORANGE = '13034';
const BANANA = '13005';

test('J27 A19 une vignette par repas : la photo coupée en rond, sinon ses deux aliments les plus caloriques', async ({ page }) => {
  await openDay(page);
  const plate = await picture(page, 'Bol poulet').locator('img').boundingBox();
  expect(plate!.width).toBeCloseTo(74, 0);
  // Au milieu de la vignette, sans toucher ses bords.
  const foods = picture(page, 'Pomme, amandes').locator('[style*="--box"]');
  await expect(foods).toHaveCount(2);
  const tile = (await picture(page, 'Pomme, amandes').boundingBox())!;
  const [first, second] = [(await foods.nth(0).boundingBox())!, (await foods.nth(1).boundingBox())!];
  expect([first.width, second.width]).toEqual([52, 38]);
  const [left, right] = [first.x - tile.x, tile.x + tile.width - second.x - second.width];
  expect(left).toBeGreaterThan(2);
  expect(right).toBeCloseTo(left, 0);
});

test('J27 à l’ouverture, un repas né d’une recette attend son assiette : il ne montre pas d’abord ses aliments', async ({ page }) => {
  await page.route('https://www.themealdb.com/images/**', (route) => route.fulfill({ headers, body: png(200, 200) }));
  const seed = async (db: Db) => {
    const entry = await createEntry(db, { day: DAY, time: '12:30', name: 'Moussaka', from_recipe: 'mealdb:53006' });
    for (const code of [APPLE, ORANGE]) await addFood(db, entry, await ciqual(db, code), { quantity: 150, unit_label: 'g', unit_amount: 1 });
  };
  await openApp(page, { now, seed, library: true });
  await loadLibrary(page); // la recette est sur l'iPhone
  await page.addInitScript(() => {
    const shown = new Set<string>();
    const look = () => document.querySelectorAll<HTMLImageElement>('main li img').forEach(({ src }) => shown.add(src.split('#')[1]!));
    new MutationObserver(look).observe(document, { childList: true, subtree: true, attributes: true });
    Object.assign(window, { shown });
  });
  await reopen(page);
  await expect(picture(page, 'Moussaka').locator('img').first()).toHaveAttribute('src', /media\/meals/);
  expect(await page.evaluate(() => [...(window as unknown as { shown: Set<string> }).shown])).toEqual([expect.stringContaining('/media/meals/')]);
});

test('A19 D15 une image vue se garde : l’appli rouverte sans réseau la montre, et ne la redemande pas', async ({ page }) => {
  const asked = await serve(page, () => 'image');
  await openApp(page, { now, seed: meals(APPLE) });
  const image = picture(page, 'Pomme').locator('img');
  await expect(image).toHaveAttribute('src', /^blob:.*#https:\/\/www\.themealdb\.com\/images\/ingredients\/apples-small\.png$/);
  await expect(picture(page, 'Pomme')).not.toContainText('🍎');
  expect(asked).toEqual(['apples']);
  await expect.poll(() => kept(page)).toHaveLength(1);
  await page.unrouteAll(); // tout appel échoue, comme sans réseau (app.ts)
  await page.reload();
  await expect(image).toBeVisible();
  expect(await image.evaluate((one: HTMLImageElement) => one.naturalWidth)).toBe(200);
  expect(asked).toEqual(['apples']);
});

test('A19 règle 9 une image demandée ne dit que son nom : ni cookie, ni page d’origine', async ({ page }) => {
  const asking = page.waitForRequest('https://www.themealdb.com/images/**');
  await openApp(page, { now, seed: meals(APPLE) });
  const request = await asking;
  const { cookie, referer } = await request.allHeaders();
  expect([request.method(), request.url(), cookie, referer]).toEqual(['GET', 'https://www.themealdb.com/images/ingredients/apples-small.png', undefined, undefined]);
});

test('A19 absente, abîmée ou coupée : le dessin, à la même place, sans message ; et pas de nouvelle demande à chaque affichage', async ({ page }) => {
  const asked = await serve(page, (name) => (name === 'apples' ? 'absente' : name === 'orange' ? 'abîmée' : 'coupée'));
  await openApp(page, { now, seed: meals(APPLE, ORANGE, BANANA) });
  for (const [name, drawing] of [['Pomme', '🍎'], ['Orange', '🍊'], ['Banane', '🍌']] as const) {
    await picture(page, name).scrollIntoViewIfNeeded();
    await expect(picture(page, name)).toContainText(drawing);
    expect((await picture(page, name).boundingBox())!.width).toBe(84);
  }
  await expect.poll(() => asked.length).toBe(3);
  for (let i = 0; i < 3; i++) {
    await tab(page, 'Réglages');
    await tab(page, 'Accueil');
    await picture(page, 'Banane').scrollIntoViewIfNeeded();
    await expect(picture(page, 'Banane')).toContainText('🍌');
  }
  expect(asked.toSorted()).toEqual(['apples', 'banana', 'orange']);
  await expect(page.getByRole('main').locator('img')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await kept(page)).toEqual([]);
});

test('A19 une image lente : le dessin en attendant, puis elle, sans rien décaler ; elle revient d’elle-même avec le réseau', async ({ page, context }) => {
  let arrive = () => {};
  const waiting = new Promise<'image'>((done) => (arrive = () => done('image')));
  const asked = await serve(page, (name) => (name === 'apples' ? waiting : 'image'));
  await openApp(page, { now, seed: meals(APPLE, ORANGE) });
  await expect(picture(page, 'Orange').locator('img')).toBeVisible();
  await expect(picture(page, 'Pomme')).toContainText('🍎');
  const places = () => page.evaluate(() => JSON.stringify([...document.querySelectorAll('main li')].map((row) => row.getBoundingClientRect().toJSON())));
  const before = await places();
  arrive();
  await expect(picture(page, 'Pomme').locator('img')).toBeVisible();
  expect(await places()).toBe(before);

  await context.setOffline(true);
  await page.evaluate(() => (document.querySelector('main [data-scroll]')!.scrollTop = 0));
  expect(asked).toEqual(['apples', 'orange']);
  await context.setOffline(false);
  await expect(picture(page, 'Pomme').locator('img')).toBeVisible();
  expect(asked, 'déjà là : rien à redemander').toEqual(['apples', 'orange']);
});

test('A19 sans réseau à l’ouverture, le dessin ; au retour du réseau, l’image, sans toucher à rien', async ({ page, context }) => {
  const asked = await serve(page, () => 'image');
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => !(window as unknown as { cut: boolean }).cut, configurable: true }));
  await page.addInitScript(() => Object.assign(window, { cut: true }));
  await openApp(page, { now, seed: meals(APPLE) });
  await expect(picture(page, 'Pomme')).toContainText('🍎');
  expect(asked, 'hors ligne, rien ne se demande').toEqual([]);
  await page.evaluate(() => (Object.assign(window, { cut: false }), window.dispatchEvent(new Event('online'))));
  await expect(picture(page, 'Pomme').locator('img')).toBeVisible();
  await context.setOffline(false);
});

test('A19 une longue liste ne demande que ce qu’on voit, et un écran d’avance', async ({ page }) => {
  // Trente fruits et légumes, un par repas de 96 px : l'accueil n'en montre qu'un ou deux à l'ouverture.
  const codes = `13039 13034 13005 13015 13014 13028 13009 13025 20019 20009 20034 20031 20053 20020 13004 20057 20059 20061 20532 15005 15004 15000 20385 4003 9104
    7001 26036 28900 22000 19590`.split(/\s+/);
  const asked = await serve(page, () => 'image');
  await openApp(page, { now, seed: meals(...codes) });
  await expect(page.getByRole('main').locator('li img').first()).toBeVisible();
  await page.waitForTimeout(500);
  const first = new Set(asked).size;
  expect(first).toBeGreaterThan(4);
  expect(first).toBeLessThan(15);
  await page.evaluate(() => (document.querySelector('main [data-scroll]')!.scrollTop = 1e6));
  await expect(page.getByRole('main').locator('li').last().locator('img')).toBeVisible();
  await expect.poll(() => new Set(asked).size).toBeGreaterThan(first);
  expect(new Set(asked).size, 'le milieu, survolé d’un trait, attend').toBeLessThan(codes.length);
});

test('A19 une recherche ne demande que les emballages qu’on voit, et un écran d’avance', async ({ page }) => {
  const asked = new Set<string>();
  await page.route('https://images.openfoodfacts.org/**', (route) => (asked.add(route.request().url()), route.fulfill({ headers, body: png(150, 200) })));
  await openApp(page, {
    now,
    seed: async (db) => {
      for (let i = 10; i < 30; i++)
        await db.run("INSERT INTO food (source, source_code, name, basis, kcal, image_url) VALUES ('off', ?, ?, 'g', 60, ?)", [
          ...[`30000000000${i}`, `Skyr essai ${i}`, `https://images.openfoodfacts.org/images/products/300/000/000/00${i}/front_fr.1.200.jpg`],
        ]);
    },
  });
  await plus(page).click();
  await page.getByRole('searchbox').fill('skyr essai');
  const rows = page.getByRole('dialog').getByRole('list', { name: 'Résultats' }).getByRole('listitem');
  await expect(rows).toHaveCount(20);
  await expect(rows.first().locator('img')).toBeVisible();
  await page.waitForTimeout(500);
  expect(asked.size).toBeGreaterThan(3);
  expect(asked.size).toBeLessThan(15);
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows.last().locator('img')).toBeVisible();
});

test('A19 la photo d’une boîte, plus haute que large, n’étire pas sa case', async ({ page }) => {
  await page.route('https://images.openfoodfacts.org/**', (route) => route.fulfill({ headers, body: png(150, 200) }));
  await openApp(page, {
    now,
    seed: async (db) => {
      const entry = await createEntry(db, { day: DAY, time: '12:30' });
      const blank = { kcal: 100, protein: 5, carbs: 10, fat: 4, fiber: null, sugars: null, salt: null };
      for (const name of ['Galettes soufflées', 'Biscuits fourrés']) {
        const id = await createFood(db, { name, basis: 'g', ...blank, unit: null });
        await db.run('UPDATE food SET image_url = ? WHERE id = ?', [`https://images.openfoodfacts.org/images/products/${id}/front_fr.1.200.jpg`, id]);
        await addFood(db, entry, id, { quantity: 100, unit_label: 'g', unit_amount: 1 });
      }
    },
  });
  const boxes = card(page, 'Galettes').locator('[style*="--box"]');
  await expect(boxes.locator('img')).toHaveCount(2);
  for (const box of await boxes.all()) {
    const { width, height } = (await box.boundingBox())!;
    expect(height).toBeCloseTo(width, 1);
    const image = (await box.locator('img').boundingBox())!;
    expect(image.height).toBeCloseTo(height, 1);
  }
});

// ------------------------------------------------------------------- Ce que l'iPhone garde (D15)

/** Les adresses gardées, avec leur poids. */
const kept = (page: Page): Promise<[string, number][]> =>
  page.evaluate(async () => {
    if (!(await indexedDB.databases()).some(({ name }) => name === 'kcalculator-images')) return [];
    const opening = indexedDB.open('kcalculator-images');
    await new Promise((done) => (opening.onsuccess = done));
    const reading = opening.result.transaction('about').objectStore('about');
    const [keys, about] = [reading.getAllKeys(), reading.getAll()];
    await new Promise((done) => (about.onsuccess = done));
    opening.result.close();
    return keys.result.map((key, i) => [String(key).split('/').at(-1)!, (about.result[i] as { size: number }).size] as [string, number]);
  });

test('D15 cinquante mégaoctets au plus : les plus anciennes s’effacent d’abord', async ({ page }) => {
  await serve(page, () => 'image');
  await openApp(page, { now, seed: meals(APPLE) });
  await expect(picture(page, 'Pomme').locator('img')).toBeVisible();
  await expect.poll(() => kept(page)).toHaveLength(1);
  // Dix images de 5 Mo déjà vues, de la plus ancienne à la plus récente.
  await page.evaluate(async () => {
    const opening = indexedDB.open('kcalculator-images');
    await new Promise((done) => (opening.onsuccess = done));
    const writing = opening.result.transaction(['about', 'bytes'], 'readwrite');
    for (let i = 0; i < 10; i++) {
      writing.objectStore('about').put({ size: 5 * 2 ** 20, seen: Date.UTC(2026, 11, 1 + i) }, `https://example.org/${i}.jpg`);
      writing.objectStore('bytes').put(new ArrayBuffer(5 * 2 ** 20), `https://example.org/${i}.jpg`);
    }
    await new Promise((done) => (writing.oncomplete = done));
    opening.result.close();
  });
  await page.reload();
  await expect(picture(page, 'Pomme').locator('img')).toBeVisible();
  await button(page, 'Ajouter au soir').click();
  await page.getByRole('searchbox').fill('orange chair');
  await expect.poll(async () => (await kept(page)).map(([name]) => name)).toContain('orange-small.png');
  const left = await kept(page);
  expect(left.reduce((sum, [, size]) => sum + size, 0)).toBeLessThanOrEqual(50 * 2 ** 20);
  const names = left.map(([name]) => name);
  expect(names).not.toContain('0.jpg');
  expect(names).toContain('9.jpg');
  expect(names, 'vue aujourd’hui').toContain('apples-small.png');
});

test('D15 rien dans la base : ni l’image, ni son adresse', async ({ page }) => {
  await serve(page, () => 'image');
  await openApp(page, { now, seed: meals(APPLE) });
  await expect(picture(page, 'Pomme').locator('img')).toBeVisible();
  await expect.poll(() => kept(page)).toHaveLength(1);
  const holds = await page.evaluate(async () => {
    const opening = indexedDB.open('kcalculator', 1);
    await new Promise((done) => (opening.onsuccess = done));
    const reading = opening.result.transaction('files').objectStore('files').getAll();
    await new Promise((done) => (reading.onsuccess = done));
    opening.result.close();
    const text = (reading.result as Uint8Array[]).map((bytes) => new TextDecoder('latin1').decode(bytes)).join('');
    return { base: text.startsWith('SQLite format 3'), address: text.includes('themealdb.com/images'), image: text.includes('IHDR') };
  });
  expect(holds).toEqual({ base: true, address: false, image: false });
});
