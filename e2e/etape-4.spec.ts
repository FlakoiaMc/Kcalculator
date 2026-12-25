import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app.ts';
import { fakeClaude, meal, nothing } from './claude.ts';

/**
 * Recette de l'étape 4 (PRD, partie 17), par l'écran seul : une phrase et une photo deviennent un repas en grammes, dont les
 * calories viennent de la base. Claude est simulé ; la table Ciqual est la vraie.
 */
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const main = (page: Page) => page.getByRole('main');

/** L'appli ouverte sur la vraie table, prête à chercher. */
async function start(page: Page) {
  await openApp(page, { now: '2026-12-24T12:30', seed: async () => {} });
  await expect(button(page, 'Ajouter')).toBeVisible();
}

async function detail(page: Page, text: string) {
  await button(page, 'Ajouter').click();
  await search(page).fill(text);
  await button(page, "Détailler avec l'IA").click();
}

/** Une photo assez grande pour que sa réduction se voie. */
async function photo(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(3000, 2000);
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#c60';
    pen.fillRect(0, 0, 3000, 2000);
    return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg' })).arrayBuffer())];
  });
  return Buffer.from(bytes);
}

const MEAL = meal(
  { nom: 'riz blanc', etat: 'cuit', grammes: 150 },
  { nom: 'œuf', etat: 'cuit', quantite: 2, unite: 'piece', grammes: 110, origine: 'donnee' },
);

test('étape 4 une phrase devient une entrée en deux gestes : grammes de l’IA, calories de la base, « ≈ » jusqu’à « C’est bon »', async ({ page }) => {
  const calls = await fakeClaude(page, ({ usage }) => (usage === 'choix' ? { choix: [{ ligne: 1, candidat: 1 }, { ligne: 2, candidat: 1 }] } : MEAL));
  await start(page);
  await detail(page, 'riz et deux oeufs');
  const card = main(page).getByRole('button', { name: /^riz/i });
  await expect(card).toContainText(/\d+\skcal/);
  await expect(card).toContainText('≈');

  const [first] = calls;
  expect(first!.usage).toBe('analyse');
  expect(first!.model).toBe('claude-haiku-5-5');
  expect(first!.text).toContain('riz et deux oeufs');
  expect(JSON.stringify(calls.map(({ body }) => body)), 'les candidats partent sans leurs calories (I7)').not.toMatch(/"messages".*kcal/);

  await card.click();
  await expect(page.getByRole('button', { name: /^Riz blanc.*150 grammes/ })).toBeVisible();
  await button(page, "C'est bon").click();
  await button(page, 'Retour').click();
  await expect(card).not.toContainText('≈');
});

test('étape 4 une photo prise sans réseau attend, survit à une fermeture, puis se remplit au retour du réseau', async ({ page, context }) => {
  const calls = await fakeClaude(page, ({ usage }) => (usage === 'choix' ? { choix: [{ ligne: 1, candidat: 1 }, { ligne: 2, candidat: 1 }] } : MEAL));
  await start(page);
  const picture = await photo(page);
  await context.setOffline(true);
  await button(page, 'Ajouter').click();
  const picker = page.waitForEvent('filechooser');
  await button(page, 'Photo').click();
  await (await picker).setFiles({ name: 'assiette.jpg', mimeType: 'image/jpeg', buffer: picture });
  await expect(main(page).getByText('En attente du réseau')).toBeVisible();
  await expect(button(page, '1 repas en attente')).toBeVisible();
  expect(calls).toHaveLength(0);

  await context.setOffline(false);
  await expect(main(page).getByRole('button', { name: /≈|quantités à vérifier/ })).toBeVisible();
  const sent = calls.find(({ usage }) => usage === 'analyse')!;
  expect(sent.model).toBe('claude-sonnet-5-6');
  expect(sent.photo).toBeGreaterThan(1000);
  expect(sent.photo, 'réduite avant de partir (I2)').toBeLessThan((picture.length * 4) / 3 + 1000);
});

test('étape 4 rien à manger sur la photo : le message de l’IA, puis saisir à la main', async ({ page }) => {
  await fakeClaude(page, () => nothing('aucun_aliment', "Je ne vois pas d'aliment."));
  await start(page);
  await detail(page, 'un cendrier');
  const card = main(page).getByRole('button', { name: /^un cendrier/ });
  await expect(card).toContainText('Analyse ratée');
  await card.click();
  await expect(page.getByText("Je ne vois pas d'aliment.")).toBeVisible();
  for (const action of ['Reprendre', 'Saisir à la main', 'Supprimer']) await expect(button(page, action)).toBeVisible();
});

test('étape 4 une réponse avec des calories est refusée (règle 1)', async ({ page }) => {
  await fakeClaude(page, () => ({ ...MEAL, lignes: MEAL.lignes.map((line) => ({ ...line, calories: 230 })) }));
  await start(page);
  await detail(page, 'riz et oeufs');
  await expect(main(page).getByText('Analyse ratée')).toBeVisible();
});

test('étape 4 « C’était de la semoule » ne change que cette ligne, après accord', async ({ page }) => {
  const corrected = {
    ...MEAL,
    lignes: [
      { ...MEAL.lignes[0]!, ligne: 1, nom: 'semoule' },
      { ...MEAL.lignes[1]!, ligne: 2 },
    ],
  };
  let correcting = false;
  await fakeClaude(page, ({ usage }) => {
    if (usage === 'choix') return { choix: [{ ligne: 1, candidat: 1 }, { ligne: 2, candidat: 1 }] };
    return correcting ? corrected : MEAL;
  });
  await start(page);
  await detail(page, 'riz et deux oeufs');
  await main(page).getByRole('button', { name: /^riz/i }).click();
  await expect(page.getByRole('button', { name: /^Riz blanc/ })).toBeVisible();
  correcting = true;
  await button(page, 'Corriger').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox').fill("c'était de la semoule, pas du riz");
  await sheet.getByRole('button', { name: 'Envoyer' }).click();
  await expect(sheet.getByText(/semoule/i).first()).toBeVisible();
  await sheet.getByRole('button', { name: 'Appliquer' }).click();
  await expect(page.getByRole('button', { name: /semoule/i }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Riz blanc/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Oeuf/ }).first()).toBeVisible();
});

test('étape 4 I17 sans clé, une phrase se lit sur l’iPhone, et une photo mène à Réglages : rien ne part', async ({ page }) => {
  const calls = await fakeClaude(page, () => MEAL, { key: null });
  await start(page);
  await button(page, 'Ajouter').click();
  await button(page, 'Photo').click();
  await expect(page.getByText('Ajoute ta clé pour analyser une photo ou une phrase.')).toBeVisible();
  await button(page, 'Ouvrir Réglages').click();
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  await button(page, 'Accueil').click();
  await expect(page.getByText('Rien noté.')).toBeVisible();
  await button(page, 'Ajouter').click();
  await search(page).fill('riz et deux oeufs');
  await button(page, 'Lire la phrase').click();
  await expect(button(page, "C'est bon")).toBeVisible();
  await expect(page.getByRole('listitem').getByRole('button', { name: /^Riz blanc/ })).toBeVisible();
  expect(calls).toHaveLength(0);
});
