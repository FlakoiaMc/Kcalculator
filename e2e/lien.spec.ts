import { expect, test, type Page } from '@playwright/test';
import type { AiLink } from '../src/core/ai.ts';
import type { Db } from '../src/db/db.ts';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { fakeClaude, type ClaudeCall } from './claude.ts';
import { checkScreen } from './ecran.ts';

/** « Coller un lien » (R13, I22). La page et la recette sont inventées : aucun essai ne lit un vrai site. */
const DAY = '2026-12-25';
const PAGE = 'https://exemple.fr/riz';
const part = (nom: string, etat: AiLink['ingredients'][number]['etat'], grammes: number, quantite = '', termes: string[] = []) => ({ nom, termes, etat, quantite, grammes });
const LINK: AiLink = {
  ...{ statut: 'ok', message: '', titre: "Riz à l'ail", portions: 4, portions_estimees: true, minutes: 25 },
  ingredients: [
    part('riz blanc', 'sec', 300, '300 g'), part('ail', 'cru', 10, '2 gousses'),
    part('ras el hanout', 'sec', 3, '1 c. à café'), part('pois chiches', 'cuit', 265, '1 boîte'),
  ],
};
const NOTHING: AiLink = { ...LINK, statut: 'pas_de_recette', titre: '', portions: 0, minutes: 0, ingredients: [] };
/** Ce que rend l'API quand l'outil n'a pas ouvert la page. */
const unread = (error_code: string, answer: AiLink = NOTHING) => ({
  raw: {
    content: [
      { type: 'web_fetch_tool_result', tool_use_id: 'srvtoolu_essai', content: { type: 'web_fetch_tool_result_error', error_code } },
      { type: 'text', text: JSON.stringify(answer) },
    ],
  },
});
/** Le choix dans la base prend le premier candidat ; le reste est la page. */
const answers = (link: object) => (call: ClaudeCall) =>
  call.usage === 'choix' ? { choix: [...call.text.matchAll(/^Ligne (\d+)\./gm)].map(([, ligne]) => ({ ligne: Number(ligne), candidat: 1 })) } : link;

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const address = (page: Page) => page.getByRole('textbox', { name: 'Adresse de la recette' });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('button', { name: new RegExp(`^${name}`) }) }).last();
const portion = (page: Page) => page.getByRole('group', { name: "Valeurs d'une portion" });
/** Le + flottant : une section vide a aussi son « Ajouter ». */
const add = (page: Page) => page.locator('main > button[aria-label=Ajouter]');
const status = (page: Page) => page.getByRole('region', { name: 'Coller un lien' }).getByRole('status');

/** L'écran, ouvert comme une saisie interrompue (D4) : l'onglet Recettes a ses propres essais. */
async function openLink(page: Page, value: object = { address: '', recipe: null }) {
  const layers = [{ id: 1, kind: 'screen', screen: { name: 'link' } }];
  const seed = (db: Db) => writeState(db, 'draft.link', { value, layers, day: DAY, leftOn: DAY });
  await openApp(page, { now: `${DAY}T12:30`, seed });
  await expect(page.getByRole('region', { name: 'Coller un lien' })).toBeVisible();
}
async function read(page: Page, typed = 'exemple.fr/riz') {
  await address(page).fill(typed);
  await button(page, 'Lire la page').click();
}
/** Quitte l'appli sans prévenir, une fois la base écrite. */
const reopen = async (page: Page) => {
  await page.waitForTimeout(600);
  await page.reload();
};

test('R13 un lien collé se lit, se relit, puis se range dans mes recettes', async ({ page }) => {
  const calls = await fakeClaude(page, answers(LINK));
  await openLink(page);
  await checkScreen(page, 'lien-vide');
  await read(page);
  await expect(field(page, 'Nom')).toHaveValue("Riz à l'ail");
  await expect(field(page, 'Portions estimées')).toHaveValue('4');
  await expect(field(page, 'Temps')).toHaveValue('25');
  // Ce que la page écrit, les grammes crus, l'aliment retenu, cru comme son poids. « 300 g » ne se dit qu'une fois.
  await expect(row(page, 'Riz blanc, cru')).toHaveText(/cru\s+1\s050\skcal\s+300\sg$/);
  await expect(row(page, 'Ail, cru')).toContainText(/2 gousses.*10\sg/s);
  await expect(row(page, 'Pois chiche')).toContainText(/1 boîte.*265\sg/s);
  // L'adresse complétée, et elle seule, est partie, avec l'outil.
  expect(calls[0]!.text).toBe(PAGE);
  expect(calls[0]!.body.tools).toEqual([expect.objectContaining({ name: 'web_fetch', max_uses: 1 })]);
  await expect(portion(page)).toContainText(/au moins\s*3\d\d\skcal/);
  await checkScreen(page, 'lien-lu');

  await field(page, 'Portions estimées').fill('2');
  await field(page, 'Portions').blur(); // corrigées, elles ne sont plus estimées
  await expect(portion(page)).toContainText(/au moins\s*7\d\d\skcal/);
  await button(page, 'Enregistrer').click();
  await expect(page.getByRole('region', { name: 'Coller un lien' })).toHaveCount(0);

  // Rangée, elle se cherche et s'ajoute comme les autres, servie : 300 g de riz cru en font 677 cuits (R10).
  await button(page, 'Retour').click();
  await add(page).click();
  await page.getByRole('searchbox', { name: 'Chercher un aliment' }).fill("riz à l'ail");
  await button(page, "Plus : Riz à l'ail").click();
  await button(page, 'Modifier la recette').click();
  await expect(field(page, 'Temps')).toHaveValue('25');
  await expect(field(page, 'Portions')).toHaveValue('2');
  await expect(row(page, 'Riz blanc, cuit')).toContainText(/1\s050\skcal.*677\sg/s);
  await expect(row(page, 'ras el hanout')).toContainText(/à compléter.*\?\skcal/s);
  await reopen(page); // rangée, la saisie est finie : elle ne se rouvre pas (D4)
  await expect(add(page)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Coller un lien' })).toHaveCount(0);
});

test('R13 poids et aliment se corrigent, une ligne se retire et revient ; les calories suivent', async ({ page }) => {
  await fakeClaude(page, answers(LINK));
  await openLink(page);
  await read(page);
  await row(page, 'Riz blanc, cru').getByRole('button', { name: /^Riz blanc, cru/ }).click();
  await field(page, 'Quantité').fill('150');
  await expect(row(page, 'Riz blanc, cru')).toContainText(/300 g.*525\skcal.*150\sg/s); // la page, puis la correction
  // Sans aliment sûr : « ? », et il se cherche.
  const spice = row(page, 'ras el hanout');
  await expect(spice).toContainText(/à compléter.*\?\skcal/s);
  await spice.getByRole('button', { name: 'Chercher', exact: true }).click();
  await expect(page.getByRole('searchbox', { name: 'Chercher un aliment' })).toHaveValue('ras el hanout');
  await page.getByRole('searchbox', { name: 'Chercher un aliment' }).fill('cumin');
  await checkScreen(page, 'lien-chercher');
  await button(page, /^Cumin, graine/).click();
  await expect(row(page, 'Cumin')).toContainText(/ras el hanout, 1 c\. à café.*3\sg/s);
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await expect(portion(page)).not.toContainText('au moins');

  await button(page, /^Plus : Ail/).click();
  await button(page, 'Supprimer').click();
  await expect(row(page, 'Ail, cru')).toHaveCount(0);
  await button(page, 'Annuler').click();
  await expect(row(page, 'Ail, cru')).toContainText('2 gousses');
  await expect(row(page, 'Riz blanc, cru')).toContainText(/150\sg/); // ce qui a changé entre-temps reste
});

test('D4 interrompue, la recette lue se retrouve telle que corrigée, sans repayer l’appel', async ({ page }) => {
  const calls = await fakeClaude(page, answers(LINK));
  await openLink(page);
  await read(page);
  await field(page, 'Nom').fill('Riz du dimanche');
  await field(page, 'Temps').fill('40');
  await reopen(page);
  await expect(field(page, 'Nom')).toHaveValue('Riz du dimanche');
  await expect(field(page, 'Temps')).toHaveValue('40');
  await expect(row(page, 'Riz blanc, cru')).toContainText(/300\sg/);
  expect(calls.filter(({ usage }) => usage === 'autre')).toHaveLength(1);
  await button(page, 'Retour').click(); // quittée exprès, elle ne revient pas
  await reopen(page);
  await expect(add(page)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Coller un lien' })).toHaveCount(0);
});

test('R13 ce qui n’est pas une adresse se dit, sans appel', async ({ page }) => {
  const calls = await fakeClaude(page, answers(LINK));
  await openLink(page);
  await read(page, 'tarte aux pommes');
  await expect(status(page)).toHaveText("Ce n'est pas l'adresse d'une page.");
  await address(page).fill('exemple.fr/riz');
  await expect(status(page)).toBeEmpty();
  expect(calls).toEqual([]);
});

test('I22 un site fermé, une page muette, une page sans recette : la phrase du tableau, et « Réessayer »', async ({ page }) => {
  const replies: object[] = [unread('url_not_allowed'), unread('url_not_accessible'), { ...NOTHING, message: 'Un article sur le riz.' }, NOTHING, { ...LINK, kcal: 400 }, LINK];
  const calls = await fakeClaude(page, (call) => (call.usage === 'choix' ? answers(LINK)(call) : replies.shift()!));
  await openLink(page);
  await read(page);
  await expect(status(page)).toHaveText('Ce site ne se laisse pas lire.');
  await expect(address(page)).toHaveValue('exemple.fr/riz');
  await button(page, 'Lire la page').click();
  await expect(status(page)).toHaveText('La page ne répond pas.');
  await checkScreen(page, 'lien-muet');
  await button(page, 'Réessayer').click();
  await expect(status(page)).toHaveText('Un article sur le riz.');
  await button(page, 'Lire la page').click();
  await expect(status(page)).toHaveText('Pas de recette sur cette page.');
  await button(page, 'Lire la page').click();
  await expect(status(page)).toHaveText("L'analyse n'a pas abouti."); // des calories dans la réponse (I3)
  expect(calls).toHaveLength(5);
  await button(page, 'Lire la page').click();
  await expect(field(page, 'Nom')).toHaveValue("Riz à l'ail");
});

test('R13 pendant la lecture, l’écran le dit et s’annule ; passée derrière, elle reprend au retour', async ({ page }) => {
  const calls = await fakeClaude(page, (call, index) => (call.usage === 'choix' ? answers(LINK)(call) : index < 2 ? new Promise<object>(() => {}) : LINK));
  await openLink(page);
  await read(page);
  await expect(status(page)).toHaveText('Claude lit la page…');
  await checkScreen(page, 'lien-lecture');
  await button(page, 'Annuler').click();
  await expect(address(page)).toHaveValue('exemple.fr/riz');
  await button(page, 'Lire la page').click();
  await expect.poll(() => calls.length).toBe(2);
  const hide = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await hide(true);
  await hide(false);
  await expect(field(page, 'Nom')).toHaveValue("Riz à l'ail");
  expect(calls.filter(({ usage }) => usage === 'autre')).toHaveLength(3);
});

test('R13 sans réseau, l’écran le dit, garde l’adresse, et la page se lit au retour', async ({ page }) => {
  const calls = await fakeClaude(page, answers(LINK));
  await openLink(page);
  await address(page).fill('exemple.fr/riz');
  await page.context().setOffline(true);
  await expect(status(page)).toHaveText('Pas de réseau. La page se lira à son retour.');
  await expect(button(page, 'Lire la page')).toBeDisabled();
  await checkScreen(page, 'lien-sans-reseau');
  expect(calls).toEqual([]);
  await page.context().setOffline(false);
  await button(page, 'Lire la page').click();
  await expect(field(page, 'Nom')).toHaveValue("Riz à l'ail");
});

test('Recette, lien sans clé : l’écran mène à Réglages, ou à une recette à la main', async ({ page }) => {
  const calls = await fakeClaude(page, answers(LINK), { key: null });
  await openLink(page);
  await expect(page.getByText('Ajoute ta clé pour lire une page.')).toBeVisible();
  await checkScreen(page, 'lien-sans-cle');
  await button(page, 'Créer à la main').click();
  await expect(field(page, 'Nom')).toHaveValue('Nouvelle recette');
  await button(page, 'Retour').click();
  await button(page, 'Ouvrir Réglages').click();
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  expect(calls).toEqual([]);
});

test('R13 « Coller » prend l’adresse du presse-papiers', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await fakeClaude(page, answers(LINK));
  await openLink(page);
  await page.evaluate(() => navigator.clipboard.writeText(' https://exemple.fr/riz '));
  await button(page, 'Coller').click();
  await expect(address(page)).toHaveValue(PAGE);
  await button(page, 'Effacer').click();
  await expect(address(page)).toHaveValue('');
});

test('R13 D12 sa photo est la mienne : ajoutée avant d’enregistrer, elle suit la recette', async ({ page }) => {
  await fakeClaude(page, answers(LINK));
  await openLink(page);
  await read(page);
  const base64 = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 800, height: 600 });
    canvas.getContext('2d')!.fillRect(100, 100, 300, 300);
    return canvas.toDataURL('image/jpeg').split(',')[1]!;
  });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Ajouter une photo').click()]);
  await chooser.setFiles({ name: 'riz.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') });
  await expect(page.locator('img[src^="blob:"]')).toBeVisible();
  await button(page, 'Retirer la photo').click();
  await expect(page.locator('img[src^="blob:"]')).toHaveCount(0);
  await button(page, 'Annuler').click();
  await expect(page.locator('img[src^="blob:"]')).toBeVisible();
  await button(page, 'Enregistrer').click();
  await button(page, 'Retour').click();
  await add(page).click();
  await page.getByRole('searchbox', { name: 'Chercher un aliment' }).fill("riz à l'ail");
  await button(page, "Plus : Riz à l'ail").click();
  await button(page, 'Modifier la recette').click();
  await expect(page.getByRole('region', { name: 'Recette', exact: true }).locator('img[src^="blob:"]')).toBeVisible();
});
