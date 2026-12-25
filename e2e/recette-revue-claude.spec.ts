import { expect, test, type Page } from '@playwright/test';
import { AI_USE } from '../src/ai/options.ts';
import { addDays } from '../src/core/day.ts';
import type { Db } from '../src/db/db.ts';
import { recordCall } from '../src/db/spending.ts';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { fakeClaude, lostNetwork, meal, type ClaudeCall } from './claude.ts';
import { simulateOff } from './off.ts';

/** Recette de la revue : tout ce qui touche à Claude (I17 à I19, A16), Claude simulé. */
const DAY = '2026-12-24';
const now = `${DAY}T12:30`;
const KEY = 'sk-ant-essai';
const seed = async () => {};
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const card = (page: Page) => page.getByRole('region', { name: 'Dépense Claude' });
const settings = (page: Page) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name: 'Réglages' }).click();
const today = (page: Page) => card(page).getByRole('row', { name: /jeudi 24 décembre/ });
const usages = (calls: ClaudeCall[]) => calls.map(({ usage }) => usage);
const count = (calls: ClaudeCall[], usage: ClaudeCall['usage']) => usages(calls).filter((one) => one === usage).length;
/** Une réponse et ses jetons. */
const paid = (json: object, input: number, output: number, more: object = {}) => ({
  raw: { content: [{ type: 'text', text: JSON.stringify(json) }], usage: { input_tokens: input, output_tokens: output }, ...more },
});

async function image(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [800, 600];
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#c8823a';
    pen.fillRect(100, 100, 400, 300);
    return canvas.toDataURL('image/jpeg').split(',')[1]!;
  });
  return { name: 'image.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}
async function shoot(page: Page, name = 'Photothèque') {
  const file = await image(page);
  await button(page, 'Ajouter').click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, name).click()]);
  await chooser.setFiles(file);
}
async function describe(page: Page, text: string) {
  await button(page, 'Ajouter').click();
  await button(page, 'Décrire').click();
  await page.getByRole('textbox', { name: 'Décris ton repas' }).fill(text);
  await button(page, 'Lire la phrase').click();
  await expect(button(page, "C'est bon")).toBeVisible();
}
const lines = (page: Page) => page.getByRole('listitem').getByRole('button', { name: /kilocalorie|calories inconnues/ });

const FIRST = {
  ...meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 }, { nom: 'tomate', etat: 'cru', grammes: 80 }, { nom: 'banane', etat: 'cru', grammes: 120 }),
  nom_entree: 'Riz tomate',
};
/** La relecture corrige le riz, garde la tomate, retire la banane, ajoute l'huile. */
const SECOND = {
  ...meal(
    { nom: 'riz blanc', etat: 'cuit', grammes: 200, ligne: 1 },
    { nom: 'tomate', etat: 'cru', grammes: 80, ligne: 2 },
    { nom: "huile d'olive vierge extra", grammes: 10, origine: 'supposee' },
  ),
  nom_entree: 'Riz à la tomate',
};
const twice = ({ usage }: ClaudeCall) => (usage === 'relecture' ? paid(SECOND, 4000, 500) : usage === 'analyse' ? paid(FIRST, 3000, 1000) : paid({ choix: [] }, 1000, 100));

test('I18 I19 règle 1 : corrigée, gardée, retirée, ajoutée ; calories de la base ; chaque appel compté une fois à son prix', async ({ page }) => {
  const calls = await fakeClaude(page, twice, { check: true });
  await openApp(page, { now, seed });
  await shoot(page);
  await button(page, /^Riz à la tomate/).click();
  await expect(lines(page)).toHaveCount(3);
  // 155, 19,2 et 899 kcal pour 100 g dans Ciqual.
  await expect(button(page, /^Riz blanc, cuit.*200 grammes, 310 kilocalories/)).toBeVisible();
  await expect(button(page, /^Tomate.*80 grammes, 15 kilocalories/)).toBeVisible();
  await expect(button(page, /^Huile d'olive.*10 grammes, 90 kilocalories/)).toBeVisible();
  await expect(page.getByRole('group', { name: "Total de l'entrée" })).toContainText('415');
  expect([count(calls, 'analyse'), count(calls, 'relecture')]).toEqual([1, 1]);
  await button(page, 'Retour').click();
  await settings(page);
  // 0,016 + 0,013 : trois centimes.
  await expect(today(page)).toHaveAccessibleName(/0,03\s\$ .*1\sphoto, 1\svérification/);
  await expect(card(page)).toContainText(new RegExp(`${calls.length}\\s?appels`));
});

test('I19 relances : la réponse coupée et la refusée comptent, la panne non', async ({ page }) => {
  let turn = 0;
  const calls = await fakeClaude(
    page,
    ({ usage }) => {
      if (usage === 'relecture') return paid({}, 100_000, 0, { stop_reason: 'refusal', content: [] });
      if (usage === 'choix') return { choix: [] };
      turn++;
      if (turn === 1) return { fail: { status: 529, headers: { 'retry-after': '1' } } };
      return turn === 2 ? paid({}, 100_000, 10_000, { stop_reason: 'max_tokens' }) : paid(FIRST, 100_000, 0);
    },
    { check: true },
  );
  await openApp(page, { now, seed });
  await shoot(page);
  await expect(button(page, /^Riz tomate/)).toBeVisible();
  await settings(page);
  // 0,30 la coupée, 0,20 la bonne, 0,20 la refusée.
  await expect(today(page)).toHaveAccessibleName(/0,70\s\$ .*2\sphotos, 1\svérification/);
  expect(calls.filter(({ usage }) => usage === 'analyse')).toHaveLength(3);
});

for (const [name, reply] of Object.entries({
  'hors schéma, avec des calories': { ...SECOND, lignes: SECOND.lignes.map((line) => ({ ...line, kcal: 999 })) },
  'qui n’est pas du JSON': { raw: { content: [{ type: 'text', text: 'Voici la liste' }] } },
  'coupée deux fois': { raw: { stop_reason: 'max_tokens', content: [] } },
  'refusée par la clé': { fail: { status: 401 } },
  'sans crédit': { fail: { status: 429 } },
  'qui ne voit rien': { statut: 'illisible', message: 'Floue', nom_entree: '', lignes: [] },
}))
  test(`I18 relecture ${name} : la première lecture sert, entière`, async ({ page }) => {
    await fakeClaude(page, ({ usage }) => (usage === 'relecture' ? reply : usage === 'analyse' ? FIRST : { choix: [] }), { check: true });
    await openApp(page, { now, seed });
    await shoot(page);
    await button(page, /^Riz tomate/).click();
    await expect(lines(page)).toHaveCount(3);
    await expect(page.getByText('999')).toHaveCount(0);
    await expect(page.getByText('Vérifié par Claude')).toHaveCount(0);
  });

test('I18 I13 appli tuée entre les deux lectures : la première ne se repaie pas, le choix dans la base non plus', async ({ page }) => {
  let killed = false;
  const odd = { ...FIRST, lignes: [...FIRST.lignes, ...meal({ nom: 'poulet fermier label', etat: 'cuit', grammes: 100 }).lignes] };
  const calls = await fakeClaude(
    page,
    ({ usage }) => (usage === 'relecture' ? (killed ? { ...odd, lignes: odd.lignes.map((line, i) => ({ ...line, ligne: i + 1 })) } : new Promise(() => {})) : usage === 'analyse' ? odd : { choix: [{ ligne: 4, candidat: 1 }] }),
    { check: true },
  );
  await openApp(page, { now, seed });
  await shoot(page);
  await expect(page.getByText('Claude vérifie…')).toBeVisible();
  await expect.poll(() => count(calls, 'relecture')).toBe(1);
  killed = true;
  await page.reload();
  await button(page, /^Riz tomate/).click();
  await expect(lines(page)).toHaveCount(4);
  expect(count(calls, 'analyse')).toBe(1);
  expect(count(calls, 'choix'), 'choix payés').toBe(1);
});

test('I17 options éteintes : la photo et l’étiquette passent quand même par Claude, la phrase non', async ({ page }) => {
  const calls = await fakeClaude(
    page,
    ({ usage }) =>
      usage === 'etiquette'
        ? { statut: 'ok', nom: 'Barre', marque: '', base: '100g', kcal: 250, kj: 1046, proteines: 10, glucides: 30, lipides: 10, sucres: 12, fibres: null, sel: 0.5 }
        : usage === 'analyse' ? FIRST : { choix: [] },
    { check: true },
  );
  await openApp(page, { now, seed: (db) => writeState(db, AI_USE, { text: false, check: false }) });
  await describe(page, '2 œufs, 150 g de riz et une tomate');
  expect(calls).toHaveLength(0);
  await button(page, 'Retour').click();
  await shoot(page);
  await expect(button(page, /^Riz tomate/)).toBeVisible();
  expect(usages(calls).filter((usage) => usage !== 'choix')).toEqual(['analyse']);
  await shoot(page, 'Étiquette');
  await expect(page.getByRole('textbox', { name: 'Calories', exact: true })).toHaveValue('250');
  expect(count(calls, 'etiquette')).toBe(1);
});

test('sans clé : la photo le dit, mène à Réglages, et rien n’attend ni ne part', async ({ page }) => {
  const calls = await fakeClaude(page, () => FIRST, { key: null });
  await openApp(page, { now, seed });
  for (const tile of ['Photo', 'Photothèque']) {
    await button(page, 'Ajouter').click();
    await button(page, tile).click();
    await expect(page.getByRole('heading', { name: 'Ajoute ta clé pour analyser une photo.' })).toBeVisible();
    await button(page, 'Ouvrir Réglages').click();
    await expect(page.getByLabel('Clé Claude')).toBeVisible();
    await button(page, 'Accueil').click();
  }
  expect(calls).toHaveLength(0);
});

test('P1 un code-barres ne passe jamais par Claude, clé et options allumées', async ({ page }) => {
  const calls = await fakeClaude(page, () => FIRST);
  const asked = await simulateOff(page, { '3017620422003': 'Skyr nature' });
  await openApp(page, { now, seed });
  await button(page, 'Ajouter').click();
  await button(page, 'Code-barres').click();
  await button(page, 'Taper le code').click();
  await page.getByRole('textbox').last().fill('3017620422003');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Skyr nature/).first()).toBeVisible();
  expect(asked.length).toBeGreaterThan(0);
  expect(calls).toHaveLength(0);
});

test('I12 I18 photo sans réseau : elle attend, puis les deux lectures partent une fois', async ({ page, context }) => {
  const calls = await fakeClaude(page, twice, { check: true });
  await openApp(page, { now, seed });
  await expect(button(page, 'Ajouter')).toBeVisible();
  await context.setOffline(true);
  await shoot(page);
  await expect(page.getByText('En attente du réseau')).toBeVisible();
  expect(calls).toHaveLength(0);
  await context.setOffline(false);
  await expect(button(page, /^Riz à la tomate/)).toBeVisible();
  expect([count(calls, 'analyse'), count(calls, 'relecture')]).toEqual([1, 1]);
});

test('I18 réseau sans débit à la relecture : le choix dans la base ne se repaie pas à chaque essai', async ({ page }) => {
  const odd = { ...FIRST, lignes: meal({ nom: 'poulet fermier label', etat: 'cuit', grammes: 100 }).lignes };
  const calls = await fakeClaude(page, ({ usage }) => (usage === 'choix' ? { choix: [{ ligne: 1, candidat: 1 }] } : odd), { check: true });
  let [cuts, lost] = [0, true];
  await page.route('https://api.anthropic.com/v1/messages', (route) => (lost && /vérifies l'analyse/.test(route.request().postData() ?? '') ? (cuts++, route.abort('internetdisconnected')) : route.fallback()));
  await openApp(page, { now, seed });
  await shoot(page);
  // La reprise se programme après la coupure, une fois la base écrite : un seul saut d'horloge passerait parfois avant elle.
  await expect.poll(async () => (await page.clock.runFor(31_000), cuts)).toBeGreaterThanOrEqual(3);
  expect(count(calls, 'choix'), 'le choix attend la fin').toBe(0);
  lost = false;
  await expect.poll(async () => (await page.clock.runFor(31_000), button(page, /^Riz tomate/).isVisible())).toBe(true);
  await button(page, /^Riz tomate/).click();
  await expect(lines(page)).toHaveCount(1);
  expect([count(calls, 'analyse'), count(calls, 'relecture')]).toEqual([1, 1]);
  expect(count(calls, 'choix'), 'choix payés').toBe(1);
});

test('I19 7, 30 et 90 jours : le premier jour compte, la veille non ; un appel après minuit va à son jour', async ({ page }) => {
  await fakeClaude(page, () => FIRST);
  const at = async (db: Db, back: number, usd: number) =>
    recordCall(db, { day: addDays(DAY, -back), at: `${addDays(DAY, -back)}T11:00:00.000Z`, purpose: 'photo', model: 'claude-sonnet-5-6', input: usd * 500_000, output: 0 });
  await openApp(page, { now, seed: async (db) => { for (const [back, usd] of [[0, 1], [6, 2], [7, 4], [29, 8], [30, 16], [89, 32], [90, 64]] as const) await at(db, back, usd); } });
  await settings(page);
  for (const [span, total] of [['7', '3,00'], ['30', '15,00'], ['90', '63,00']] as const) {
    await card(page).getByRole('radio', { name: `${span}\u00a0j`, exact: true }).check();
    await expect(card(page)).toContainText(`${total}\u00a0$`);
  }
});

test('I19 un appel à 0 h 10 se range au jour de l’iPhone, pas à celui de Londres', async ({ page }) => {
  await fakeClaude(page, () => FIRST);
  await openApp(page, { now: '2026-12-25T00:10', seed });
  await shoot(page);
  await expect(button(page, /^Riz tomate/)).toBeVisible();
  await settings(page);
  await expect(card(page).getByRole('row', { name: /vendredi 25 décembre/ })).toHaveCount(1);
  await expect(card(page).getByRole('row', { name: /jeudi 24 décembre/ })).toHaveCount(0);
});

test('I1 I19 la clé n’est ni dans la base, ni dans ai_call, ni dans l’export', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(navigator, { canShare: () => true, share: async ({ files }: { files: File[] }) => void Object.assign(window, { exported: files[0] }) });
  });
  await fakeClaude(page, twice, { check: true });
  await openApp(page, { now, seed });
  await shoot(page);
  await expect(button(page, /^Riz à la tomate/)).toBeVisible();
  await settings(page);
  await button(page, 'Exporter').click();
  await expect(page.getByText("Dernière sauvegarde aujourd'hui.")).toBeVisible();
  const found = await page.evaluate(async (key) => {
    const text = (bytes: ArrayBuffer | Uint8Array) => new TextDecoder('latin1').decode(bytes);
    const file = text(await (window as unknown as { exported: File }).exported.arrayBuffer());
    const db = await new Promise<IDBDatabase>((done) => (indexedDB.open('kcalculator').onsuccess = (e) => done((e.target as IDBOpenDBRequest).result)));
    const base = await new Promise<Uint8Array>((done) => (db.transaction('files').objectStore('files').get('base').onsuccess = (e) => done((e.target as IDBRequest).result)));
    const holders = Object.keys(localStorage).filter((name) => localStorage.getItem(name)!.includes(key));
    return { size: [file.length > 10_000, base.byteLength > 10_000], exported: file.includes(key), base: text(base).includes(key), holders };
  }, KEY);
  expect(found).toEqual({ size: [true, true], exported: false, base: false, holders: ['kcal.key'] });
});

test('I18 relecture muette : la première lecture, déjà payée, sert en moins de trois minutes', async ({ page }) => {
  const odd = { ...FIRST, lignes: [...FIRST.lignes, ...meal({ nom: 'poulet fermier label', etat: 'cuit', grammes: 100 }).lignes] };
  const calls = await fakeClaude(page, ({ usage }) => (usage === 'relecture' ? new Promise(() => {}) : usage === 'analyse' ? odd : { choix: [{ ligne: 4, candidat: 1 }] }), { check: true });
  await openApp(page, { now, seed });
  await shoot(page);
  await expect.poll(() => count(calls, 'relecture')).toBe(1);
  let waited = 0;
  for (; waited < 600 && !(await button(page, /^Riz tomate/).isVisible()); waited += 10) {
    await page.clock.runFor(10_000);
    await page.waitForTimeout(60);
  }
  expect(waited, `secondes d'attente, ${count(calls, 'relecture')} relectures envoyées`).toBeLessThan(180);
  expect([count(calls, 'analyse'), count(calls, 'relecture'), count(calls, 'choix')]).toEqual([1, 1, 1]);
});

test('I17 réseau sans débit, phrase chez Claude : elle attend et se remplit une fois', async ({ page }) => {
  const calls = await fakeClaude(page, () => FIRST);
  const back = await lostNetwork(page);
  await openApp(page, { now, seed });
  await button(page, 'Ajouter').click();
  await button(page, 'Décrire').click();
  await page.getByRole('textbox', { name: 'Décris ton repas' }).fill('riz tomate banane');
  await button(page, 'Détailler avec Claude').click();
  await expect(page.getByText('En attente du réseau')).toBeVisible();
  await back();
  await expect(button(page, /^riz tomate banane.*kilocalories/i)).toBeVisible();
  expect(count(calls, 'analyse')).toBe(1);
});

/** Des phrases de tous les jours, et ce que l'entrée doit peser, à la louche : [phrase, lignes, kcal au plus]. */
const SAID: [phrase: string, lines: number, most: number][] = [
  ['un bol de lait demi-écrémé', 1, 130],
  ['20 g de beurre demi-sel', 1, 150],
  ["une dizaine d'amandes", 1, 200],
  ['dix noisettes', 1, 150],
  ['deux œufs durs', 1, 200],
  ['1 kg 200 de pommes de terre', 1, 1300],
  ["le matin j'ai pris un café", 1, 10],
  ['le soir une pomme', 1, 100],
  ['2 fois 100 g de riz', 1, 320],
  ['deux tartines beurrées', 1, 400],
];
for (const [phrase, wanted, most] of SAID)
  test(`A16 « ${phrase} » : ${wanted} ligne, ${most} kcal au plus`, async ({ page }) => {
    await openApp(page, { now, seed });
    await describe(page, phrase);
    await expect(lines(page).first()).toBeVisible();
    const kcal = Number((await page.getByRole('group', { name: "Total de l'entrée" }).innerText()).match(/(\d[\d\s]*)(?=\s*(kcal|$|\n))/)?.[1]?.replace(/\s/g, ''));
    const names = await lines(page).evaluateAll((all) => all.map((el) => el.getAttribute('aria-label') ?? el.textContent ?? ''));
    expect.soft(names, 'lignes').toHaveLength(wanted);
    expect(kcal, names.join(' | ')).toBeLessThanOrEqual(most);
  });

test('A16 « 2 x 100 g de yaourt » : 200 g, ou au moins une quantité à relire', async ({ page }) => {
  await openApp(page, { now, seed });
  await describe(page, '2 x 100 g de yaourt');
  await expect(lines(page)).toHaveAccessibleName(/200 grammes|supposé/);
});
