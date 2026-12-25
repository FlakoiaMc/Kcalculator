/** Les gestes communs aux essais dans le navigateur (plan, partie 5). */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { openSchema } from '../src/db/migrate.ts';
import { openNode } from '../src/db/node.ts';
import { applyReference, readReference } from '../src/db/reference.ts';
import type { StorageKind } from '../src/db/web.ts';
import { serveLibrary } from './bibliotheque.ts';

interface Options {
  /** Heure de la page, à Paris : '2026-12-24T12:30'. Elle avance ensuite normalement ; page.clock la déplace. */
  now?: string;
  /** Plante le décor avec les vraies requêtes de src/db/. La base a déjà son schéma et Ciqual. L'appli démarre en repli. */
  seed?: (db: Db) => Promise<void>;
  /** Sans décor : où l'appli range sa base neuve. */
  storage?: StorageKind;
  /** Laisse arriver le vrai pack de produits, 7 Mo. */
  pack?: boolean;
  /** Montre le parcours du premier lancement, passé d'office ailleurs. */
  welcome?: boolean;
  /** Des photos de repas déjà prises, par nom : ce que cite entry.photo_file (D12). */
  photos?: Record<string, Buffer>;
  /** Sert une petite bibliothèque inventée à la place de TheMealDB (bibliotheque.ts). Sans elle, les recettes ne se chargent pas. */
  library?: boolean;
}

/** Le parcours du premier lancement, déjà vu : pour un essai qui ouvre l'appli lui-même. */
export const skipWelcome = (context: BrowserContext) => context.addInitScript(() => localStorage.setItem('kcal.welcome', 'vu'));

export async function openApp(page: Page, { now, seed, storage, pack, welcome, library, photos = {} }: Options = {}): Promise<void> {
  await stayHome(page);
  await noPictures(page);
  await serveLibrary(page, library ?? false);
  if (!welcome) await skipWelcome(page.context());
  // Un page.route de l'essai passe avant : il peut servir un petit pack.
  if (!pack) await page.context().route('**/produits_fr.sqlite*', (route) => route.abort());
  if (now) await page.clock.install({ time: new Date(now) });
  if (seed) await prepare(page, await databaseFile(seed, await furnished()), photos);
  else if (storage) await prepare(page, storage);
  else await page.goto('./');
}

/** Rien ne sort de la machine. Un `page.route` de l'essai passe avant : c'est ainsi qu'une API se simule. */
async function stayHome(page: Page): Promise<void> {
  await page.context().route(
    (url) => url.protocol.startsWith('http') && url.hostname !== 'localhost',
    (route) => {
      expect.soft(route.request().url(), 'appel vers un autre hôte, à simuler avec page.route').toBe('');
      return route.abort();
    },
  );
}

/** Les images d'Open Food Facts et de TheMealDB : absentes, comme sans réseau, et le dessin prend leur place (A19). */
async function noPictures(page: Page): Promise<void> {
  await page.context().route(/^https:\/\/(images\.openfoodfacts\.org|www\.themealdb\.com\/images)\//, (route) => route.abort());
}

/** Dépose une base, ou le choix d'un stockage, là où src/db/web.ts et worker.ts les cherchent ; puis ouvre l'appli. */
async function prepare(page: Page, what: Buffer | StorageKind, photos: Record<string, Buffer> = {}): Promise<void> {
  await page.route('**/decor.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.route('**/decor.db', (route) => route.fulfill({ body: what as Buffer }));
  await page.route('**/decor-photo/*', (route) => route.fulfill({ body: photos[decodeURIComponent(route.request().url().split('/').at(-1)!)]! }));
  await page.goto('./decor.html');
  await page.evaluate(async (names) => {
    if (!names.length) return;
    const opening = indexedDB.open('kcalculator-photos', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('photos');
    await new Promise((resolve) => (opening.onsuccess = resolve));
    for (const name of names) {
      const bytes = await (await fetch(`./decor-photo/${encodeURIComponent(name)}`)).arrayBuffer();
      const writing = opening.result.transaction('photos', 'readwrite');
      writing.objectStore('photos').put(bytes, name);
      await new Promise((resolve) => (writing.oncomplete = resolve));
    }
    opening.result.close();
  }, Object.keys(photos));
  await page.evaluate(async (storage) => {
    if (storage) return localStorage.setItem('kcal.storage', storage);
    const bytes = new Uint8Array(await (await fetch('./decor.db')).arrayBuffer());
    await new Promise((resolve, reject) => {
      const opening = indexedDB.open('kcalculator', 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('files');
      opening.onerror = () => reject(opening.error);
      opening.onsuccess = () => {
        const writing = opening.result.transaction('files', 'readwrite');
        writing.objectStore('files').put(bytes, 'base');
        writing.oncomplete = resolve;
        writing.onabort = () => reject(writing.error);
      };
    });
  }, typeof what === 'string' ? what : undefined);
  await page.unroute('**/decor.html');
  await page.unroute('**/decor.db');
  await page.unroute('**/decor-photo/*');
  // L'appli remplace cette page : le geste retour ne doit pas y revenir.
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => location.replace('./'))]);
}

/** Schéma et table Ciqual, préparés une fois par processus : un décor ne coûte alors que ses propres écritures. */
let ready: Promise<Buffer> | undefined;
function furnished(): Promise<Buffer> {
  return (ready ??= databaseFile(async (db) => {
    const file = openNode('public/ciqual.sqlite');
    await applyReference(db, await readReference(file));
    await file.close();
  }));
}

/** Les octets d'une base remplie dans Node. */
export async function databaseFile(fill: (db: Db) => Promise<void>, from?: Buffer): Promise<Buffer> {
  const folder = await mkdtemp(join(tmpdir(), 'kcal-'));
  const path = join(folder, 'base.db');
  try {
    if (from) await writeFile(path, from);
    const db = openNode(path);
    try {
      await openSchema(db);
      await fill(db);
    } finally {
      await db.close();
    }
    return await readFile(path);
  } finally {
    await rm(folder, { recursive: true });
  }
}

/** Ce que l'écran montre : .captures/<nom>.png. */
export async function capture(page: Page, nom: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `.captures/${nom}.png`, animations: 'disabled' });
}

/**
 * Le + flottant, sur chaque onglet : un jour vide a aussi son « Ajouter », dans la section du moment (J34). Visible, il dit que rien ne
 * couvre l'onglet : `main` se cherche par son rôle, qu'un écran couvert n'a plus.
 */
export const plus = (page: Page) => page.getByRole('main').locator('> button[aria-label=Ajouter]');

/**
 * La bibliothèque inventée (library: true), téléchargée et calculée, puis retour à l'accueil. L'onglet Recettes la demande sans attendre le
 * pack (R8) ; ailleurs, un essai qui ne l'ouvre pas n'aurait aucune recette.
 */
export async function loadLibrary(page: Page): Promise<void> {
  const tab = (name: string) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name }).click();
  await tab('Recettes');
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('kcal-recettes')).keys()).length)).toBe(26);
  await expect(page.getByText(/^Les recettes arrivent/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /kilocalories/ }).first()).toBeVisible();
  await tab('Accueil');
}

/**
 * L'appli fermée, puis rouverte, avec tout ce que l'iPhone garde. Le WebKit de Playwright, lui, perd les Cache, donc la bibliothèque, avec la
 * dernière page qui les tient : une page à côté les tient pendant ce temps.
 */
export async function reopen(page: Page): Promise<void> {
  const beside = await page.context().newPage();
  await beside.route('**/a-cote.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await beside.goto('./a-cote.html');
  await beside.evaluate(async () => void Object.assign(window, { held: await Promise.all((await caches.keys()).map((name) => caches.open(name))) }));
  await page.reload();
}

/** L'onglet Analyse, vue « Corps » : il s'ouvre sur « Assiette » (S16). */
export async function openBody(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name: 'Analyse' }).click();
  await page.getByRole('radio', { name: 'Corps' }).check({ force: true });
}

/**
 * Cherche un aliment, touche son « + » et attend que le compte du bas de la feuille l'ait pris. Ouvre la feuille au
 * besoin et la laisse ouverte : trois appels font une entrée de trois lignes (J5).
 */
export async function addFood(page: Page, recherche: string, nom: string): Promise<void> {
  const field = page.getByRole('searchbox', { name: 'Chercher un aliment' }); // la feuille qui s'en va n'a plus de rôle
  if (!(await field.isVisible())) await plus(page).click();
  await field.fill(recherche);
  const add = page.getByRole('button', { name: `Ajouter ${nom}`, exact: true });
  await add.waitFor();
  const count = page.getByRole('button', { name: /^\d+ aliments? ·/ });
  const before = (await count.isVisible()) ? parseInt(await count.innerText()) : 0;
  await add.click();
  await expect(count).toHaveText(new RegExp(`^${before + 1} aliment`));
}
