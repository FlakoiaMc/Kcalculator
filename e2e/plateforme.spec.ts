import { expect, test, type Page } from '@playwright/test';
import * as journal from '../src/db/journal.ts';
import { openNode } from '../src/db/node.ts';
import type { StorageKind } from '../src/db/web.ts';
import { databaseFile, openApp } from './app.ts';
import { probe } from './banc/probe.ts';

const NO_OPFS = 'le WebKit de Playwright n’a pas de fichiers OPFS';

/** Charge le banc et ouvre la base, gardée dans window.database. Rend le stockage choisi, ou le nom de l'erreur. */
async function open(page: Page, storage?: StorageKind): Promise<string> {
  if (!page.url().includes('/banc/')) await page.goto('./');
  return page.evaluate(async (storage) => {
    try {
      window.database = await window.bench.openWeb(storage && { storage });
      return window.database.storage;
    } catch (error) {
      return (error as Error).constructor.name;
    }
  }, storage);
}

async function reopen(page: Page): Promise<string> {
  await page.reload();
  return open(page);
}

const all = (page: Page, sql: string) => page.evaluate((sql) => window.database.db.all(sql), sql);
const script = (page: Page, sql: string) => page.evaluate((sql) => window.database.db.script(sql), sql);

/** Tue la page net, sans la laisser finir : dans Chromium, son processus meurt. */
async function kill(page: Page): Promise<void> {
  if (page.context().browser()!.browserType().name() === 'chromium') {
    const session = await page.context().newCDPSession(page);
    const dead = page.waitForEvent('crash');
    session.send('Page.crash').catch(() => undefined);
    await dead;
  }
  await page.close();
}

/** Glisse du code en tête du worker : de quoi imiter une panne du navigateur. `page.unroute` la répare. */
async function sabotage(page: Page, code: string): Promise<void> {
  await page.route(/\/src\/db\/worker\.ts/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${code};\n${await response.text()}` });
  });
}

const noOpfs = 'delete FileSystemFileHandle.prototype.createSyncAccessHandle';
/** Les fichiers de la base refusent de s'ouvrir. Celui que la bibliothèque crée pour s'essayer s'ouvre, comme en vrai. */
const failing = (name: string) => `{
  const { createSyncAccessHandle } = FileSystemFileHandle.prototype;
  FileSystemFileHandle.prototype.createSyncAccessHandle = function (...options) {
    if (this.name.includes('sync-check')) return createSyncAccessHandle.apply(this, options);
    return Promise.reject(new DOMException('panne', '${name}'));
  };
}`;

for (const storage of ['opfs', 'indexeddb'] as const) {
  test.describe(`base dans ${storage}`, () => {
    test.skip(({ browserName }) => storage === 'opfs' && browserName === 'webkit', NO_OPFS);

    test('écrire, recharger, relire', async ({ page }) => {
      expect(await open(page, storage)).toBe(storage);
      await script(page, "CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('gardé')");
      expect(await reopen(page)).toBe(storage);
      expect(await all(page, 'SELECT v FROM t')).toEqual([{ v: 'gardé' }]);
    });

    test('mêmes valeurs, mêmes types et mêmes erreurs que node:sqlite', async ({ page }) => {
      await open(page, storage);
      expect(await page.evaluate(() => window.bench.probe(window.database.db))).toEqual(await probe(openNode()));
    });

    test('page tuée sitôt une écriture répondue : rien de perdu', async ({ page, context }) => {
      await open(page, storage);
      await script(page, 'CREATE TABLE t (v); INSERT INTO t VALUES (zeroblob(8000000))'); // une copie lente, pour voir si la réponse l'attend
      await page.exposeFunction('die', () => kill(page));
      await page
        .evaluate(() => window.database.db.run("INSERT INTO t VALUES ('répondue')").then(() => (window as unknown as { die(): void }).die()))
        .catch(() => undefined);
      await expect.poll(() => page.isClosed()).toBe(true);

      const next = await context.newPage();
      await open(next);
      expect(await all(next, "SELECT v FROM t WHERE typeof(v) = 'text'")).toEqual([{ v: 'répondue' }]);
    });

    test('page tuée pendant une transaction : tout ou rien', async ({ page, context }) => {
      await open(page, storage);
      await page.evaluate(async () => {
        const { db } = window.database;
        // Un cache minuscule : SQLite entame le fichier avant la fin de la transaction, comme il le ferait pour une grosse.
        await db.script(`PRAGMA cache_size = 5; CREATE TABLE t (v TEXT);
          INSERT INTO t WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 50)
                        SELECT 'avant' || hex(zeroblob(5000)) FROM n`);
        await new Promise<void>((written) => {
          void db.tx(async (tx) => {
            await tx.run("UPDATE t SET v = replace(v, 'avant', 'après')");
            written();
            await new Promise(() => undefined);
          });
        });
      });
      await kill(page);

      const next = await context.newPage();
      await open(next);
      expect(await all(next, 'PRAGMA integrity_check')).toEqual([{ integrity_check: 'ok' }]);
      expect(await all(next, 'SELECT substr(v, 1, 5) AS v, count(*) AS rows FROM t GROUP BY 1')).toEqual([{ v: 'avant', rows: 50 }]);
    });

    test('page tuée au hasard, quatre fois : chaque transaction répondue est là, entière', async ({ page, context }) => {
      await open(page, storage);
      await script(page, 'CREATE TABLE t (n INTEGER, half INTEGER)');
      let current = page;
      for (let round = 0; round < 4; round++) {
        let answered = 0;
        await current.exposeFunction('answered', (n: number) => (answered = n));
        await current.evaluate(() => {
          const { db } = window.database;
          void (async () => {
            const from = (await db.get<{ n: number }>('SELECT coalesce(max(n), 0) AS n FROM t'))!.n;
            for (let n = from + 1; ; n++) {
              await db.tx(async (tx) => {
                await tx.run('INSERT INTO t VALUES (?, 1)', [n]);
                await tx.run('INSERT INTO t VALUES (?, 2)', [n]);
              });
              (window as unknown as { answered(n: number): void }).answered(n);
            }
          })();
        });
        await expect.poll(() => answered).toBeGreaterThan(0);
        await current.waitForTimeout(Math.random() * 150);
        await kill(current);

        current = await context.newPage();
        await open(current);
        const [state] = (await all(current, 'SELECT max(n) AS last, count(*) AS halves FROM t')) as { last: number; halves: number }[];
        expect(state!.last).toBeGreaterThanOrEqual(answered);
        expect(state!.halves).toBe(2 * state!.last);
      }
      expect(await all(current, 'PRAGMA integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    });

    test('lieu de la base oublié : elle se retrouve', async ({ page }) => {
      await open(page, storage);
      await script(page, "CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('gardé')");
      await page.evaluate(() => localStorage.clear());
      expect(await reopen(page)).toBe(storage);
      expect(await all(page, 'SELECT v FROM t')).toEqual([{ v: 'gardé' }]);
    });

    test('deux fenêtres : la seconde est refusée, puis s’ouvre quand la première se ferme', async ({ page, context }) => {
      await open(page, storage);
      await script(page, "CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('gardé')");
      const second = await context.newPage();
      expect(await open(second)).toBe('AlreadyOpenError');
      expect(await all(page, 'SELECT v FROM t')).toEqual([{ v: 'gardé' }]);

      await page.close();
      expect(await open(second)).toBe(storage);
      expect(await all(second, 'SELECT v FROM t')).toEqual([{ v: 'gardé' }]);
    });

    test('recharger au milieu des écritures, huit fois : la base rouvre toujours', async ({ page }) => {
      await open(page, storage);
      await script(page, 'CREATE TABLE t (v)');
      for (let round = 0; round < 8; round++) {
        await page.evaluate(() => {
          for (let i = 0; i < 20; i++) void window.database.db.run('INSERT INTO t VALUES (zeroblob(100000))');
        });
        expect(await reopen(page)).toBe(storage);
      }
    });

    test('erreur SQL : ce qui était validé reste, le reste s’annule, la suite marche', async ({ page }) => {
      await open(page, storage);
      await script(page, "CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('un')");
      await expect(script(page, "INSERT INTO t VALUES ('deux'); SELEC 1")).rejects.toThrow('near "SELEC": syntax error');
      await reopen(page);
      expect(await all(page, 'SELECT v FROM t')).toEqual([{ v: 'un' }, { v: 'deux' }]);

      const half = page.evaluate(() =>
        window.database.db.tx(async (tx) => {
          await tx.run("INSERT INTO t VALUES ('à moitié')");
          await tx.run('INSERT INTO absente VALUES (1)');
        }),
      );
      await expect(half).rejects.toThrow('no such table: absente');
      await script(page, "INSERT INTO t VALUES ('trois')");
      await reopen(page);
      expect(await all(page, 'SELECT v FROM t')).toEqual([{ v: 'un' }, { v: 'deux' }, { v: 'trois' }]);
    });

    test('A7 3 500 aliments écrits d’un coup', async ({ page }) => {
      await open(page, storage);
      const ms = await page.evaluate(async () => {
        const { db } = window.database;
        await window.bench.openSchema(db);
        const foods = Array.from({ length: 3500 }, (_, i) => ({
          ...{ code: String(10_000 + i), name: `Œuf numéro ${i}, cuit à l'étouffée, sans matière grasse ajoutée` },
          ...{ food_group: 'viandes, œufs, poissons et assimilés', food_subgroup: null, family: null, kcal: i / 10, protein: 12.5, carbs: 0.7 },
          ...{ fat: null, fiber: 0, sugars: 0.3, salt: 0.25 },
        }));
        const units = foods.map(({ code }) => ({ code, label: 'œuf', kind: 'piece' as const, amount: 50, position: 1 }));
        const start = performance.now();
        await window.bench.applyReference(db, { version: '1', foods, units });
        return performance.now() - start;
      });
      expect(ms).toBeLessThan(5000);
      await reopen(page);
      expect(await all(page, 'SELECT count(*) AS n, count(fat) AS fat FROM food')).toEqual([{ n: 3500, fat: 0 }]);
    });

    test('base provisoire : lue et modifiée à part de la vraie', async ({ page }) => {
      const bytes = [...(await databaseFile((db) => db.script("CREATE TABLE meta (v TEXT); INSERT INTO meta VALUES ('œuf')")))];
      await open(page, storage);
      const seen = await page.evaluate(async (bytes) => {
        const { db, openBytes } = window.database;
        await db.script('CREATE TABLE t (v TEXT)');
        const provisional = await openBytes(Uint8Array.from(bytes));
        await provisional.tx((tx) => tx.batch('INSERT INTO meta VALUES (?)', Array.from({ length: 1000 }, (_, i) => [`${i}`])));
        const count = await provisional.get('SELECT count(*) AS n, min(v) AS first, max(v) AS last FROM meta');
        await provisional.close();
        return { count, tables: await db.all('SELECT name FROM sqlite_schema') };
      }, bytes);
      expect(seen).toEqual({ count: { n: 1001, first: '0', last: 'œuf' }, tables: [{ name: 't' }] });
    });

    test('base provisoire : un fichier qui n’en est pas une est refusé, la vraie continue', async ({ page }) => {
      await open(page, storage);
      const refused = await page.evaluate(() =>
        window.database.openBytes(new TextEncoder().encode('<!doctype html>'.repeat(500))).then(
          () => 'ouvert',
          (error: Error & { code: string }) => [error.code, error.message],
        ),
      );
      expect(refused).toEqual(['SQLITE_NOTADB', 'file is not a database']);
      expect(await all(page, 'SELECT 1 AS one')).toEqual([{ one: 1 }]);
    });

    test('fermée, la base se rouvre dans la même page', async ({ page }) => {
      await open(page, storage);
      await page.evaluate(() => window.database.db.close());
      expect(await open(page)).toBe(storage);
    });
  });
}

test('copie refusée par IndexedDB : l’écriture échoue et rien n’en reste, la suivante passe', async ({ page }) => {
  await open(page, 'indexeddb');
  const refuseNext = () =>
    page.workers()[0]!.evaluate(() => {
      const { put } = IDBObjectStore.prototype;
      IDBObjectStore.prototype.put = () => {
        IDBObjectStore.prototype.put = put;
        throw new DOMException('Plus de place.', 'QuotaExceededError');
      };
    });

  await script(page, 'PRAGMA foreign_keys = ON');
  await refuseNext();
  await expect(script(page, 'CREATE TABLE t (v TEXT)')).rejects.toThrow('Plus de place.');
  expect(await all(page, 'SELECT * FROM sqlite_schema')).toEqual([]);

  await script(page, "CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('gardé')");
  await refuseNext();
  await expect(script(page, "INSERT INTO t VALUES ('refusé')")).rejects.toThrow('Plus de place.');
  expect(await all(page, 'SELECT v FROM t')).toEqual([{ v: 'gardé' }]);
  expect(await all(page, 'PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);

  await script(page, "INSERT INTO t VALUES ('suivant')");
  await reopen(page);
  expect(await all(page, 'SELECT v FROM t')).toEqual([{ v: 'gardé' }, { v: 'suivant' }]);
});

test.describe('A7 copie de Ciqual', () => {
  const update = (page: Page) =>
    page.evaluate(() => window.bench.updateReference(window.database).catch((error: Error) => error.message));
  const FOODS = 'SELECT count(*) AS n FROM food';
  let expected: unknown;

  test.beforeAll(async () => {
    expected = await openNode('public/ciqual.sqlite').all(FOODS);
  });
  test.beforeEach(async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.bench.openSchema(window.database.db));
  });

  test('au premier lancement seulement', async ({ page }) => {
    expect(await update(page)).toBe(true);
    expect(await all(page, FOODS)).toEqual(expected);
    await reopen(page);
    expect(await update(page)).toBe(false);
    expect(await all(page, FOODS)).toEqual(expected);
  });

  test('réseau coupé ou fichier absent : une erreur, rien d’écrit, puis elle reprend', async ({ page }) => {
    await page.route('**/ciqual.sqlite', (route) => route.abort());
    expect(await update(page)).toMatch(/fetch|load/i);
    await page.unrouteAll();
    await page.route('**/ciqual.sqlite', (route) => route.fulfill({ status: 404, body: '<!doctype html>' }));
    expect(await update(page)).toBe('ciqual.sqlite ne se charge pas (404).');
    await page.unrouteAll();
    expect(await all(page, FOODS)).toEqual([{ n: 0 }]);
    expect(await update(page)).toBe(true);
    expect(await all(page, FOODS)).toEqual(expected);
  });

  test('appli tuée pendant la copie : elle reprend au lancement suivant', async ({ page, context }) => {
    const received = page.waitForEvent('requestfinished', (request) => request.url().endsWith('/ciqual.sqlite'));
    void update(page).catch(() => undefined);
    await received;
    await page.waitForTimeout(Math.random() * 200);
    await kill(page);

    const next = await context.newPage();
    await open(next);
    const [{ n }] = (await all(next, FOODS)) as [{ n: number }];
    expect(await update(next)).toBe(n === 0); // tout ou rien
    expect(await all(next, FOODS)).toEqual(expected);
    expect(await all(next, 'PRAGMA integrity_check')).toEqual([{ integrity_check: 'ok' }]);
  });
});

test.describe('choix du stockage', () => {
  test('OPFS d’abord, sinon IndexedDB, sans rien demander', async ({ page, browserName }) => {
    expect(await open(page)).toBe(browserName === 'webkit' ? 'indexeddb' : 'opfs');
  });

  test('localStorage force le repli', async ({ page }) => {
    await page.goto('./');
    await page.evaluate(() => localStorage.setItem('kcal.storage', 'indexeddb'));
    expect(await open(page)).toBe('indexeddb');
  });

  test('née dans IndexedDB, la base y reste quand OPFS revient', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', NO_OPFS);
    await sabotage(page, noOpfs);
    expect(await open(page)).toBe('indexeddb');
    await script(page, "CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('gardé')");

    await page.unrouteAll();
    await page.evaluate(() => localStorage.clear());
    expect(await reopen(page)).toBe('indexeddb');
    expect(await all(page, 'SELECT v FROM t')).toEqual([{ v: 'gardé' }]);
  });

  test('née dans OPFS, une panne d’OPFS se dit : jamais de base vide à la place', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', NO_OPFS);
    await open(page);
    await script(page, "CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('gardé')");

    for (const [code, error] of [
      [noOpfs, 'Error'],
      [failing('UnknownError'), 'Error'],
      [failing('InvalidStateError'), 'AlreadyOpenError'], // le nom de WebKit pour un fichier encore tenu
    ] as const) {
      await sabotage(page, code);
      expect(await reopen(page)).toBe(error);
      await page.unrouteAll();
    }
    // Même si l'appli a oublié où elle était : le dossier OPFS existe, on ne repart pas de zéro ailleurs.
    await sabotage(page, failing('UnknownError'));
    await page.evaluate(() => localStorage.clear());
    expect(await reopen(page)).toBe('Error');
    await page.unrouteAll();

    expect(await reopen(page)).toBe('opfs');
    expect(await all(page, 'SELECT v FROM t')).toEqual([{ v: 'gardé' }]);
  });

  test('tuée au premier lancement, un seul fichier créé sur six : elle s’ouvre et écrit au lancement suivant', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', NO_OPFS);
    await sabotage(page, `{
      const { getFileHandle } = FileSystemDirectoryHandle.prototype;
      let made = 0;
      FileSystemDirectoryHandle.prototype.getFileHandle = function (name, options) {
        const stuck = options?.create && !name.includes('sync-check') && ++made > 1;
        return stuck ? new Promise(() => undefined) : getFileHandle.call(this, name, options);
      };
    }`);
    await page.goto('./');
    await page.evaluate(() => void window.bench.openWeb());
    const files = () =>
      page.evaluate(async () => {
        const count = async (folder: FileSystemDirectoryHandle): Promise<number> => {
          let n = 0;
          for await (const item of (folder as unknown as { values(): AsyncIterable<FileSystemHandle> }).values())
            n += item.kind === 'file' ? 1 : await count(item as FileSystemDirectoryHandle);
          return n;
        };
        return count(await navigator.storage.getDirectory());
      });
    await expect.poll(files).toBe(1);
    await page.unrouteAll();

    expect(await reopen(page)).toBe('opfs');
    await script(page, "CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('gardé')");
    expect(await reopen(page)).toBe('opfs');
    expect(await all(page, 'SELECT v FROM t')).toEqual([{ v: 'gardé' }]);
  });

  test('fichiers encore tenus et lieu oublié : on attend, sans ouvrir de base vide ailleurs', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', NO_OPFS);
    await sabotage(page, failing('NoModificationAllowedError'));
    expect(await open(page)).toBe('AlreadyOpenError');
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
  });

  test('verrou rendu après un instant : la base s’ouvre sans erreur', async ({ page, context }) => {
    const old = await context.newPage();
    await old.goto('./');
    await old.evaluate(() => {
      void navigator.locks.request('kcalculator', () => new Promise((release) => setTimeout(release, 700)));
    });
    expect(await open(page)).toMatch(/opfs|indexeddb/);
  });

  test('moteur introuvable : une erreur, pas une attente sans fin', async ({ page }) => {
    await page.route(/\/src\/db\/worker\.ts/, (route) => route.abort());
    expect(await open(page)).toBe('Error');
  });
});

test.describe('openApp', () => {
  test('plante le décor avec les vraies requêtes : l’appli démarre en repli, à l’heure dite', async ({ page }) => {
    await openApp(page, {
      now: '2026-12-24T12:30',
      seed: async (db) => {
        const [rice] = await db.all<{ id: number }>("SELECT id FROM food WHERE name LIKE 'Riz blanc%' LIMIT 1");
        const entryId = await journal.createEntry(db, { day: '2026-12-24', time: '12:10' });
        await journal.addFood(db, entryId, rice!.id, { quantity: 150, unit_label: 'g', unit_amount: 1 });
      },
    });
    expect(await page.evaluate(() => `${new Date()}`)).toMatch(/^Thu Dec 24 2026 12:30:\d\d GMT\+0100/);
    expect(await page.evaluate(() => history.length), 'la page vide du départ, puis l’appli : rien entre les deux').toBe(2);

    expect(await open(page)).toBe('indexeddb');
    expect(await all(page, 'SELECT day, time, meal FROM entry')).toEqual([{ day: '2026-12-24', time: '12:10', meal: 'lunch' }]);
    expect(await all(page, 'SELECT kcal > 150 AS counted FROM day_total')).toEqual([{ counted: 1 }]);
    const updated = await page.evaluate(() => window.bench.updateReference(window.database));
    expect(updated, 'Ciqual est déjà dans le décor').toBe(false);
  });

  test('sans décor, choisit le stockage demandé', async ({ page }) => {
    await openApp(page, { storage: 'indexeddb' });
    expect(await open(page)).toBe('indexeddb');
    expect(await all(page, 'SELECT * FROM sqlite_schema')).toEqual([]);
  });

  test('un appel simulé passe', async ({ page }) => {
    await page.route('https://exemple.test/**', (route) =>
      route.fulfill({ body: 'simulé', headers: { 'access-control-allow-origin': '*' } }),
    );
    await openApp(page);
    expect(await page.evaluate(async () => (await fetch('https://exemple.test/')).text())).toBe('simulé');
  });

  test('un appel qui sort de la machine est arrêté et fait échouer l’essai', async ({ page }) => {
    test.fail(); // l'échec est ce qu'on attend
    await openApp(page);
    await page.evaluate(() => fetch('https://exemple.test/').catch(() => undefined));
  });
});

test.describe('démarrage', () => {
  const app = (page: Page) => page.getByRole('heading', { name: 'Appli affichée' });
  const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
  const start = (page: Page) => page.goto('./demarrage.html');

  test('deux fenêtres : « déjà ouverte ailleurs », puis « Réessayer »', async ({ page, context }) => {
    await start(page);
    await expect(app(page)).toBeVisible();
    const second = await context.newPage();
    await start(second);
    await expect(second.getByRole('heading', { name: 'KCalculator est déjà ouverte ailleurs.' })).toBeVisible();
    await page.close();
    await button(second, 'Réessayer').click();
    await expect(app(second)).toBeVisible();
  });

  test('partie 16 la base ne s’ouvre pas : un texte à copier, puis « Réessayer »', async ({ page, browserName }) => {
    await page.route(/\/src\/db\/worker\.ts/, (route) => route.abort());
    await start(page);
    const text = page.getByText('Écran : Démarrage');
    await expect(text).toHaveText(/^Écran : Démarrage\nCode : Error\nMessage : Le moteur de la base ne s'est pas chargé\.$/);

    if (browserName === 'chromium') {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await button(page, 'Copier').click();
      await expect(button(page, 'Copié')).toBeVisible();
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied.replaceAll('\r', '')).toBe(await text.textContent()); // Windows ajoute des retours chariot
    }
    await page.unrouteAll();
    await button(page, 'Réessayer').click();
    await expect(app(page)).toBeVisible();
  });

  test('partie 16 un long message, texte à 200 % : tout se lit en défilant, « Réessayer » compris', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'le WebKit mobile de Playwright n’a pas de molette');
    const refuses = "onmessage = ({ data }) => postMessage({ id: data.id, error: { code: 'X', message: 'Un long message. '.repeat(60) } })";
    await page.route(/\/src\/db\/worker\.ts/, (route) => route.fulfill({ contentType: 'text/javascript', body: refuses }));
    await start(page);
    await page.addStyleTag({ content: 'html { font-size: 34px !important }' });
    await expect(page.getByRole('heading')).toBeInViewport();
    await expect(button(page, 'Réessayer')).not.toBeInViewport();
    await page.mouse.move(200, 400);
    // Sur une machine chargée, le premier coup de molette se perd parfois : on défile encore, comme on le ferait.
    await expect(async () => {
      await page.mouse.wheel(0, 9_000);
      await expect(button(page, 'Réessayer')).toBeInViewport({ ratio: 1, timeout: 1_000 });
    }).toPass();
  });

  test('la base ne répond jamais : après dix secondes, on le dit', async ({ page }) => {
    await page.clock.install();
    await page.route(/\/src\/db\/worker\.ts/, (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
    await start(page);
    await page.waitForFunction(() => document.querySelector('#root'));
    await page.clock.runFor(9_000);
    await expect(button(page, 'Réessayer')).toHaveCount(0);
    await page.clock.runFor(2_000);
    await expect(page.getByText('Message : La base ne répond pas.')).toBeVisible();
  });

  test('partie 16 l’appli plante à l’affichage : un texte à copier', async ({ page }) => {
    await start(page);
    await button(page, 'Planter').click();
    await expect(page.getByText('Écran : Accueil')).toHaveText(/Code : Error\nMessage : plantage à l’affichage$/);
    await button(page, 'Réessayer').click();
    await expect(app(page)).toBeVisible();
  });

  test('retour au premier plan : le stockage se tait sans rien dire, l’appli se recharge', async ({ page }) => {
    await sabotage(page, "new BroadcastChannel('silence').onmessage = () => { self.postMessage = () => undefined; }");
    await page.clock.install();
    await start(page);
    await expect(app(page)).toBeVisible();
    await page.evaluate(() => {
      Object.assign(window, { before: true });
      new BroadcastChannel('silence').postMessage('');
    });
    await page.waitForTimeout(100); // le temps que le worker l'entende
    const reload = page.waitForEvent('load');
    await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
    await page.clock.runFor(14_000);
    expect(await page.evaluate(() => 'before' in window), 'une longue écriture a le temps de finir').toBe(true);
    await page.clock.runFor(2_000);
    await reload;
    await expect(app(page)).toBeVisible();
  });

  test('retour au premier plan : rien ne bouge si la base répond, sinon l’appli se recharge', async ({ page, browserName }) => {
    await start(page);
    await expect(app(page)).toBeVisible();
    const comeBack = () =>
      page.evaluate(() => {
        (window as unknown as { before: boolean }).before = true;
        document.dispatchEvent(new Event('visibilitychange'));
      });
    const reloaded = () => page.evaluate(() => !(window as unknown as { before?: boolean }).before).catch(() => false);

    await comeBack();
    await all(page, 'SELECT 1'); // la vérification est passée devant
    await page.waitForTimeout(100);
    expect(await reloaded()).toBe(false);

    // Ce que fait iOS quand il coupe le stockage d'une appli en arrière-plan.
    await page.workers()[0]!.evaluate((opfs) => {
      const dead = () => {
        throw new DOMException('AccessHandle is closed', 'InvalidStateError');
      };
      if (opfs) Object.assign((globalThis as never as Record<string, { prototype: object }>).FileSystemSyncAccessHandle!.prototype, { read: dead });
      else indexedDB.open = dead;
    }, browserName !== 'webkit');
    await comeBack();
    await expect.poll(reloaded).toBe(true);
    await expect(app(page)).toBeVisible();
  });
});
