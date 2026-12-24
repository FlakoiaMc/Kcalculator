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
}

/** Le parcours du premier lancement, déjà vu : pour un essai qui ouvre l'appli lui-même. */
export const skipWelcome = (context: BrowserContext) => context.addInitScript(() => localStorage.setItem('kcal.welcome', 'vu'));

export async function openApp(page: Page, { now, seed, storage, pack, welcome }: Options = {}): Promise<void> {
  await stayHome(page);
  if (!welcome) await skipWelcome(page.context());
  // Un page.route de l'essai passe avant : il peut servir un petit pack.
  if (!pack) await page.context().route('**/produits_fr.sqlite*', (route) => route.abort());
  if (now) await page.clock.install({ time: new Date(now) });
  if (seed) await prepare(page, await databaseFile(seed, await furnished()));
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

/** Dépose une base, ou le choix d'un stockage, là où src/db/web.ts et worker.ts les cherchent ; puis ouvre l'appli. */
async function prepare(page: Page, what: Buffer | StorageKind): Promise<void> {
  await page.route('**/decor.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.route('**/decor.db', (route) => route.fulfill({ body: what as Buffer }));
  await page.goto('./decor.html');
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

/** Ce que l'écran montre, en clair puis en sombre : .captures/<nom>-clair.png et -sombre.png. */
export async function capture(page: Page, nom: string): Promise<void> {
  for (const [colorScheme, suffix] of [['light', 'clair'], ['dark', 'sombre']] as const) {
    await page.emulateMedia({ colorScheme });
    await page.screenshot({ path: `.captures/${nom}-${suffix}.png`, animations: 'disabled' });
  }
  await page.emulateMedia({ colorScheme: null });
}

/**
 * Cherche un aliment, touche son « + » et attend que le compte du bas de la feuille l'ait pris. Ouvre la feuille au
 * besoin et la laisse ouverte : trois appels font une entrée de trois lignes (J5).
 */
export async function addFood(page: Page, recherche: string, nom: string): Promise<void> {
  const field = page.getByRole('searchbox', { name: 'Chercher un aliment' }); // la feuille qui s'en va n'a plus de rôle
  if (!(await field.isVisible())) await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await field.fill(recherche);
  const plus = page.getByRole('button', { name: `Ajouter ${nom}`, exact: true });
  await plus.waitFor();
  const count = page.getByRole('button', { name: /^\d+ aliments? ·/ });
  const before = (await count.isVisible()) ? parseInt(await count.innerText()) : 0;
  await plus.click();
  await expect(count).toHaveText(new RegExp(`^${before + 1} aliment`));
}
