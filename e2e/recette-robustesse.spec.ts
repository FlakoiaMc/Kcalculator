import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { createRecipe } from '../src/db/recipes.ts';
import { saveTargets } from '../src/db/targets.ts';
import { writeState } from '../src/db/state.ts';
import { databaseFile, openApp, plus } from './app.ts';
import { fakeClaude, meal } from './claude.ts';
import { checkScreen } from './ecran.ts';

/** Recette de robustesse : écritures qui se croisent, appli tuée entre deux écritures, base qui grossit. */
const DAY = '2026-12-24';
const now = `${DAY}T13:05`;
const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const idOf = async (db: Db, code: string) => (await db.get<{ id: number }>("SELECT id FROM food WHERE source_code = ? AND source = 'ciqual'", [code]))!.id;

async function lunch(db: Db, open = true) {
  const entryId = await createEntry(db, { day: DAY, time: '12:30' });
  for (const code of ['9104', '13039', '22000']) await addLine(db, entryId, await idOf(db, code), g(100));
  if (open) await writeState(db, 'draft.decor', { value: 0, layers: [{ id: 1, kind: 'screen', screen: { name: 'entry', entryId } }], day: DAY, leftOn: DAY });
}
/** La rangée entière : le nom d'un côté, la quantité de l'autre (J35). */
const line = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });
const row = (page: Page, name: string) => line(page, name).getByRole('button', { name: new RegExp(`^${name}`) });
async function dropRice(page: Page) {
  await page.getByRole('button', { name: /^Plus : Riz blanc/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await expect(row(page, 'Riz blanc')).toHaveCount(0);
}

test('J15 « Annuler » le retrait d’une ligne garde la quantité changée entre-temps sur une autre', async ({ page }) => {
  await openApp(page, { now, seed: (db) => lunch(db) });
  await dropRice(page);
  await row(page, 'Pomme').click();
  const field = page.getByRole('textbox', { name: 'Quantité' });
  await field.fill('250');
  await field.press('Enter');
  await expect(line(page, 'Pomme')).toContainText('250 g');
  await button(page, 'Annuler').click();
  await expect(row(page, 'Riz blanc')).toBeVisible();
  await expect(line(page, 'Pomme')).toContainText('250 g');
});

test('J15 « Annuler » le retrait d’une ligne garde l’aliment ajouté entre-temps', async ({ page }) => {
  await openApp(page, { now, seed: (db) => lunch(db) });
  await dropRice(page);
  await button(page, 'Ajouter un aliment').click();
  await page.getByRole('searchbox', { name: 'Chercher un aliment' }).fill('banane');
  await page.getByRole('button', { name: /^Ajouter Banane, chair/ }).first().click();
  await expect(page.getByRole('button', { name: /^\d+ aliments? ·/ })).toBeVisible();
  await button(page, 'Annuler').last().click({ timeout: 4000 });
  await page.waitForTimeout(500); // le temps de l'écrire : une appli tuée à cet instant n'aurait rien promis
  await page.reload();
  await button(page, /^Riz blanc.*|^Pomme.*|^Oeuf.*/).first().click();
  await expect(row(page, 'Riz blanc')).toBeVisible();
  await expect(row(page, 'Banane')).toBeVisible();
});

async function waitingMeal(db: Db, name: string) {
  const id = await createEntry(db, { day: DAY, time: '12:30', name });
  await db.run("INSERT INTO analysis (entry_id, kind, input_text) VALUES (?, 'text', ?)", [id, name]);
}
const riceMeal = () => meal({ nom: 'riz blanc', termes: ['riz blanc cuit'], etat: 'cuit', grammes: 150 });
async function remove(page: Page, name: string) {
  await button(page, `Plus : ${name}`).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
}

test('J15 I12 repas supprimé pendant son analyse, réponse arrivée, « Annuler » : il se remplit quand même', async ({ page }) => {
  test.setTimeout(60_000);
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  const calls = await fakeClaude(page, async ({ usage }, i) => {
    if (usage !== 'analyse') return { choix: [] };
    if (!i) await held;
    return riceMeal();
  });
  await openApp(page, { seed: (db) => waitingMeal(db, 'couscous'), now });
  await expect(page.getByText('Analyse en cours')).toBeVisible();
  await expect.poll(() => calls.length).toBe(1);
  await remove(page, 'couscous');
  await expect(button(page, 'Annuler')).toBeVisible();
  answer();
  await page.waitForTimeout(800);
  await button(page, 'Annuler').click();
  await expect(page.getByRole('listitem').filter({ hasText: 'couscous' })).toBeVisible();
  await expect(page.getByText('Analyse en cours')).toHaveCount(0, { timeout: 30_000 });
});

test('J15 I12 repas en file supprimé puis rendu après le passage de la file : son analyse part', async ({ page }) => {
  test.setTimeout(60_000);
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  const calls = await fakeClaude(page, async ({ usage }) => {
    if (usage !== 'analyse') return { choix: [] };
    await held;
    return riceMeal();
  });
  await openApp(page, { now, seed: async (db) => (await waitingMeal(db, 'premier'), await waitingMeal(db, 'second')) });
  await expect.poll(() => calls.length).toBe(1);
  await remove(page, 'second');
  await expect(button(page, 'Annuler')).toBeVisible();
  answer();
  await page.waitForTimeout(800);
  await button(page, 'Annuler').click();
  await expect.poll(() => calls.filter((c) => c.usage === 'analyse').length, { timeout: 30_000 }).toBe(2);
});

test('D7 I12 un repas en attente dans la sauvegarde importée s’analyse sans quitter l’appli', async ({ page }) => {
  test.setTimeout(60_000);
  const calls = await fakeClaude(page, ({ usage }) => (usage === 'analyse' ? riceMeal() : { choix: [] }));
  await openApp(page, { now, seed: (db) => lunch(db, false) });
  await button(page, 'Réglages').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByText('Importer', { exact: true }).click();
  await (await chooser).setFiles({ name: 'a.db', mimeType: 'application/octet-stream', buffer: await databaseFile((db) => waitingMeal(db, 'couscous')) });
  await button(page, 'Remplacer').click();
  await expect(page.getByRole('listitem').filter({ hasText: 'couscous' })).toBeVisible();
  await expect.poll(() => calls.length, { timeout: 20_000 }).toBeGreaterThan(0);
});

test('D6 appli tuée pendant le partage : la sauvegarde ne passe pas pour faite', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = () => ((window as any).shared = true, new Promise(() => {}));
  });
  await openApp(page, { now, seed: (db) => lunch(db, false) });
  await button(page, 'Réglages').click();
  await expect(page.getByText('Aucune sauvegarde.')).toBeVisible();
  await button(page, 'Exporter').click();
  await page.waitForFunction(() => (window as any).shared);
  await page.reload();
  await button(page, 'Réglages').click();
  await expect(page.getByText(/Aucune sauvegarde\.|Dernière sauvegarde/)).toHaveText('Aucune sauvegarde.');
});

for (const place of ['indexeddb', 'opfs'] as const)
  test(`partie 15 D9 la base a disparu (${place}) : l’appli le dit au lieu de rouvrir vide`, async ({ page, browserName }) => {
    test.skip(place === 'opfs' && browserName === 'webkit');
    if (place === 'opfs') {
      await openApp(page, { storage: 'opfs' });
      await expect(plus(page)).toBeVisible();
    } else {
      await openApp(page, { now, seed: (db) => lunch(db, false) });
      await expect(page.getByRole('listitem').filter({ hasText: 'Riz blanc' })).toBeVisible();
    }
    await page.route('**/vide.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto('./vide.html');
    expect(await page.evaluate(() => localStorage.getItem('kcal.storage'))).toBe(place);
    await page.evaluate(async (place) => {
      if (place === 'opfs') {
        const root = await navigator.storage.getDirectory();
        for (let i = 0; ; i++) {
          try { await root.removeEntry('.kcalculator', { recursive: true }); break; }
          catch (error) { if (i > 30) throw error; await new Promise((r) => setTimeout(r, 100)); }
        }
      } else await new Promise((resolve, reject) => {
        const gone = indexedDB.deleteDatabase('kcalculator');
        gone.onsuccess = resolve; gone.onerror = reject;
      });
    }, place);
    await page.goto('./');
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `.captures/recette-robustesse-disparue-${place}.png` });
    await expect(page.getByText(/disparu|effac|introuvable|restaure|sauvegarde/i).first()).toBeVisible();
  });

const lost = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('kcal.base', '1'));
  await openApp(page, { now, storage: 'indexeddb' });
  await expect(page.getByRole('heading', { name: 'Tes repas ne sont plus sur cet iPhone.' })).toBeVisible();
};
test('D13 D9 D7 base disparue : un fichier refusé le dit, une sauvegarde ramène les repas, et ils tiennent', async ({ page }) => {
  await lost(page);
  await checkScreen(page, 'base-disparue');
  const choose = async (buffer: Buffer) => {
    const picking = page.waitForEvent('filechooser');
    await button(page, 'Importer une sauvegarde').click();
    await (await picking).setFiles({ name: 'a.db', mimeType: 'application/octet-stream', buffer });
  };
  await choose(Buffer.from('Une photo de vacances'));
  await expect(page.getByText("Ce fichier n'est pas une sauvegarde KCalculator. Rien n'a changé.")).toBeVisible();
  await page.reload();
  await choose(await databaseFile(async (db) => {
    const entryId = await createEntry(db, { day: DAY, time: '12:30', name: 'Soupe de courge' });
    await db.run("INSERT INTO entry_line (entry_id, position, name, quantity, kcal) VALUES (?, 0, 'Soupe', 100, 40)", [entryId]);
  }));
  const card = page.getByRole('listitem').filter({ hasText: 'Soupe de courge' });
  await expect(card).toBeVisible();
  await expect(page.getByText('1 entrée importée')).toBeVisible();
  await page.reload();
  await expect(card).toBeVisible();
});

test('D13 D9 base disparue, « Repartir de zéro » : un journal vide, sans reposer la question', async ({ page }) => {
  await lost(page);
  await button(page, 'Repartir de zéro').click();
  await expect(plus(page)).toBeVisible();
  await page.reload();
  await expect(plus(page)).toBeVisible();
});

test('mesure : deux ans de données', async ({ page }) => {
  test.setTimeout(180_000);
  const seed = async (db: Db) => {
    const foods = await db.all<{ id: number; name: string }>("SELECT id, name FROM food WHERE source='ciqual' AND kcal IS NOT NULL ORDER BY id LIMIT 400");
    await saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, '2025-01-01');
    await db.tx(async (tx) => {
      const day = (i: number) => new Date(Date.UTC(2026, 11, 24 - i)).toISOString().slice(0, 10);
      const entries: any[] = [], lines: any[] = [];
      for (let e = 0; e < 3000; e++) {
        const d = 749 - Math.floor(e / 4);
        entries.push([e + 1, day(d), ['08:00', '12:30', '16:00', '20:00'][e % 4]!, ['breakfast', 'lunch', 'snack', 'dinner'][e % 4]!]);
        for (let l = 0; l < 4; l++) lines.push([e + 1, l, foods[(e * 7 + l * 31) % 400]!.id]);
      }
      await tx.batch('INSERT INTO entry (id, day, time, meal) VALUES (?,?,?,?)', entries);
      await tx.batch(`INSERT INTO entry_line (entry_id, position, food_id, name, quantity, kcal, protein, carbs, fat)
        SELECT ?1, ?2, id, name, 120, kcal, protein, carbs, fat FROM food WHERE id = ?3`, lines);
      await tx.batch('INSERT INTO weighing (day, kg) VALUES (?, ?)', Array.from({ length: 700 }, (_, i) => [day(i), 80 + (i % 30) / 10]));
    });
  };
  await openApp(page, { now, seed });
  await expect(page.getByRole('listitem').first()).toBeVisible();
  const opens: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t = Date.now();
    await page.reload();
    await expect(page.getByRole('listitem').first()).toBeVisible();
    opens.push(Date.now() - t);
  }
  let t = Date.now();
  await plus(page).click();
  await expect(page.getByRole('searchbox', { name: 'Chercher un aliment' })).toBeVisible();
  const sheet = Date.now() - t;
  t = Date.now();
  await page.getByRole('searchbox', { name: 'Chercher un aliment' }).fill('riz');
  await expect(page.getByRole('button', { name: /^Ajouter Riz blanc, cuit/ }).first()).toBeVisible();
  const search = Date.now() - t;
  t = Date.now();
  await page.getByRole('button', { name: /^Ajouter Riz blanc, cuit/ }).first().click();
  await expect(page.getByRole('button', { name: /^\d+ aliments? ·/ })).toBeVisible();
  const add = Date.now() - t;
  await page.keyboard.press('Escape');
  await page.reload();
  await button(page, 'Réglages').click();
  t = Date.now();
  const download = page.waitForEvent('download');
  await button(page, 'Exporter').click();
  const size = (await readFile(await (await download).path())).length;
  console.log(`MESURE ouvertures ${opens} ms ; feuille ${sheet} ; recherche ${search} ; ajout ${add} ; export ${Date.now() - t} ms, ${(size / 1e6).toFixed(1)} Mo`);
});

for (const lasting of [false, true])
  test(`D1 J14 une panne d’OPFS au moment de valider, ${lasting ? 'qui dure' : 'passagère'} : ce qui se relit après un échec est ce qui sera là au lancement`, async ({ page }) => {
    test.setTimeout(120_000);
    const port = Number(process.env.E2E_PORT ?? 4173) + 2000;
    const BREAK = `
      let count = 0, failAt = -1, lasting = false;
      new BroadcastChannel('panne').onmessage = ({ data }) => { [failAt, lasting] = data; count = 0; };
      for (const name of ['write', 'flush', 'truncate']) {
        const real = FileSystemSyncAccessHandle.prototype[name];
        FileSystemSyncAccessHandle.prototype[name] = function (...args) {
          if (failAt >= 0) { const now = count++; if (lasting ? now >= failAt : now === failAt) throw new DOMException('plein', 'QuotaExceededError'); }
          return real.apply(this, args);
        };
      }\n`;
    await page.route('**/src/db/worker.ts*', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: BREAK + (await response.text()) });
    });
    const url = `http://localhost:${port}/Kcalculator/e2e/banc/`;
    await page.goto(url);
    const open = () => page.evaluate(async () => {
      window.database = await window.bench.openWeb({ storage: 'opfs' });
      const { db } = window.database;
      await db.script('CREATE TABLE IF NOT EXISTS a (n REAL); INSERT INTO a SELECT 0 WHERE NOT EXISTS (SELECT 1 FROM a)');
    });
    await open();
    const seen: string[] = [];
    const wrong: string[] = [];
    for (let at = 0; at < 40; at++) {
      const result = await page.evaluate(async ([at, lasting]) => {
        const { db } = window.database;
        const channel = new BroadcastChannel('panne');
        const say = async (data: unknown) => (channel.postMessage(data), await new Promise((r) => setTimeout(r, 40)));
        const { n: before } = (await db.get<{ n: number }>('SELECT n FROM a'))!;
        await say([at, lasting]);
        const outcome = await db.tx((tx) => tx.run('UPDATE a SET n = n + 1')).then(() => 'ok', (e) => `échec ${e.code}`);
        await say([-1, false]);
        const after = await db.get<{ n: number }>('SELECT n FROM a').then((r) => r!.n - before, (e) => `illisible ${e.code}`);
        return { before, outcome, after };
      }, [at, lasting] as const);
      await page.reload();
      await open();
      const kept = (await page.evaluate(() => window.database.db.get<{ n: number }>('SELECT n FROM a')))!.n - result.before;
      const line = `${at} : ${result.outcome}, relu ${result.after}, rouvert ${kept}`;
      seen.push(line);
      // Le journal pas effacé, l'écriture est parfois gardée malgré l'erreur : write() relit, l'écran le montre.
      if ((result.outcome === 'ok' && kept !== 1) || result.after !== kept) wrong.push(line);
      if (result.outcome === 'ok' && at > 25) break;
    }
    console.log(`PANNE ${lasting ? 'durable' : 'passagère'}\n${seen.join('\n')}`);
    expect(wrong).toEqual([]);
  });

test('J14 D4 une quantité tapée, l’appli tuée sans quitter le champ : elle est gardée', async ({ page }) => {
  await openApp(page, { now, seed: (db) => lunch(db) });
  await row(page, 'Pomme').click();
  await page.getByRole('textbox', { name: 'Quantité' }).fill('250');
  await page.waitForTimeout(1000);
  await page.reload();
  if (!(await page.getByRole('textbox', { name: 'Nom' }).isVisible())) await button(page, /^(Riz blanc|Pomme|Oeuf).*/).first().click();
  await expect(line(page, 'Pomme')).toContainText('250 g');
});

test('J15 R1 « Annuler » le retrait d’une ligne de recette garde la quantité changée entre-temps', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await lunch(db, false);
      const recipeId = await createRecipe(db, { name: 'chili', entryId: 1 });
      await writeState(db, 'draft.decor', { value: 0, layers: [{ id: 1, kind: 'screen', screen: { name: 'recipe', recipeId } }], day: DAY, leftOn: DAY });
    },
  });
  await dropRice(page);
  await row(page, 'Pomme').click();
  const field = page.getByRole('textbox', { name: 'Quantité' });
  await field.fill('250');
  await field.press('Enter');
  await expect(line(page, 'Pomme')).toContainText('250 g');
  await button(page, 'Annuler').click();
  await expect(row(page, 'Riz blanc')).toBeVisible();
  await expect(line(page, 'Pomme')).toContainText('250 g');
});
