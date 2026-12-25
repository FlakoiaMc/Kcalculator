import { expect, test, type Page } from '@playwright/test';
import type { FoodInput, Quantity } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry, setEntry, type NewEntry } from '../src/db/journal.ts';
import { writeState } from '../src/db/state.ts';
import { addPending } from '../src/db/products.ts';
import { openApp, plus } from './app.ts';
import { month, plate, TODAY } from './decor.ts';
import { checkScreen } from './ecran.ts';
import { simulateOff } from './off.ts';

/** Le repas ouvert (partie 6), sans passer par l'accueil : la pile d'une saisie interrompue se rouvre au lancement (D4). */
const DAY = '2026-12-24';
const g = (quantity: number): Quantity => ({ quantity, unit_label: 'g', unit_amount: 1 });
const EGGS: Quantity = { quantity: 2, unit_label: 'œuf sans coquille', unit_amount: 50 };
/** Code Ciqual, ou fiche créée pour l'essai. */
type Line = [food: string | FoodInput, quantity: Quantity];
const EGG: Line = ['22000', EGGS];
const RICE: Line = ['9104', g(150)];
const APPLE: Line = ['13039', g(150)];
const UNKNOWN: Line = ['9107', g(100)];

const personal = (name: string, more: Partial<FoodInput> = {}): FoodInput => ({
  ...{ name, basis: 'g', unit: null, kcal: 400, protein: 10, carbs: 50, fat: 18 },
  ...{ fiber: null, sugars: null, salt: null },
  ...more,
});

async function openEntry(page: Page, lines: Line[], entry: Partial<NewEntry> = {}, openLine?: number) {
  const seed = async (db: Db) => {
    const entryId = await createEntry(db, { day: DAY, time: '12:30', ...entry });
    const ids: number[] = [];
    for (const [food, quantity] of lines) {
      const foodId =
        typeof food === 'string'
          ? (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [food]))!.id
          : await createFood(db, food);
      ids.push(await addFood(db, entryId, foodId, quantity));
    }
    if (entry.portions) await setEntry(db, entryId, { portions: entry.portions });
    const screen = { name: 'entry', entryId, ...(openLine !== undefined && { lineId: ids[openLine] }) };
    const layers = [{ id: 1, kind: 'screen', screen }];
    await writeState(db, 'draft.decor', { value: 0, layers, day: DAY, leftOn: DAY });
  };
  await openApp(page, { now: `${DAY}T13:05`, seed });
  await expect(page.getByLabel('Nom')).toBeVisible();
}

const line = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });
const row = (page: Page, name: string) => line(page, name).getByRole('button', { name: new RegExp(`^${name}`) });
const quantity = (page: Page) => page.getByRole('textbox', { name: 'Quantité' });
const part = (page: Page) => page.getByRole('textbox', { name: 'Ma part' });
const more = (page: Page, group: string) => page.getByRole('group', { name: group, exact: true }).getByRole('button', { name: 'Plus', exact: true });
const total = (page: Page) => page.getByRole('group', { name: 'Total du repas' });
const act = async (page: Page, name: string, action: string) => {
  await page.getByRole('button', { name: `Plus : ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: action }).click();
};

test('J3 J14 ma part change le total et tous les aliments ; de 0,05 à 50 parts', async ({ page }) => {
  await openEntry(page, [EGG, RICE]);
  await expect(total(page)).toContainText('373 kcal'); // 140 + 232,5
  await expect(part(page)).toHaveValue('250');
  await more(page, 'Ma part').click();
  await expect(part(page)).toHaveValue('260');
  await part(page).fill('375'); // une part et demie
  await expect(total(page)).toContainText('559 kcal'); // 558,75
  await expect(line(page, 'Riz blanc')).toContainText('225 g');
  await expect(line(page, 'Oeuf cru')).toContainText('150 g');
  await part(page).fill('3');
  await part(page).blur();
  await expect(part(page), 'pas moins de 0,05 part').toHaveValue('13');
  await expect(total(page)).toContainText('19 kcal');
});

test('J4 l’avant-dernière ligne retirée, celle qui reste absorbe les parts, et « Ma part » règle sa quantité', async ({ page }) => {
  await openEntry(page, [EGG, RICE], { portions: 2 });
  await expect(part(page)).toHaveValue('250'); // la base en garde la moitié
  await act(page, 'Oeuf cru', 'Supprimer');
  await expect(part(page)).toHaveValue('150');
  await expect(line(page, 'Riz blanc')).toContainText('150 g');
  await more(page, 'Ma part').click();
  await expect(line(page, 'Riz blanc')).toContainText('160 g');
});

test('J7 changer l’heure redéduit la section ; changer la section laisse l’heure', async ({ page }) => {
  await openEntry(page, [EGG]);
  await expect(page.getByLabel('Section')).toHaveValue('lunch');
  await page.getByLabel('Heure').fill('20:10');
  await expect(page.getByLabel('Section')).toHaveValue('dinner');
  await page.getByLabel('Section').selectOption('Matin');
  await expect(page.getByLabel('Section')).toHaveValue('breakfast');
  await expect(page.getByLabel('Heure')).toHaveValue('20:10');
});

test('J7 le jour se change au calendrier', async ({ page }) => {
  await openEntry(page, [EGG]);
  await page.getByRole('button', { name: 'Plus : Repas' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Changer le jour' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /23 décembre/ }).click();
  await expect(page.getByRole('button', { name: 'Jour, Hier' })).toBeVisible();
});

test('J8 sans nom choisi, l’entrée porte ses lignes ; vidé, son nom y revient', async ({ page }) => {
  await openEntry(page, [EGG, RICE]);
  const name = page.getByLabel('Nom');
  await expect(name).toHaveValue('');
  await expect(name).toHaveAttribute('placeholder', 'Oeuf cru, riz blanc');
  await name.fill('Riz sauté');
  await name.blur();
  await expect(name).toHaveValue('Riz sauté');
  await name.fill('');
  await expect(name).toHaveAttribute('placeholder', 'Oeuf cru, riz blanc');
});

test('J12 une ligne touchée ouvre son éditeur, une seule à la fois ; pas de 10 en grammes, virgule acceptée', async ({ page }) => {
  await openEntry(page, [EGG, RICE]);
  await expect(quantity(page)).toHaveCount(0);
  await row(page, 'Oeuf cru').click();
  await expect(quantity(page)).toHaveValue('2');
  await row(page, 'Riz blanc').click();
  await expect(quantity(page)).toHaveCount(1);
  await expect(quantity(page)).toHaveValue('150');
  await more(page, 'Quantité').click();
  await expect(line(page, 'Riz blanc')).toContainText('160 g');
  await quantity(page).fill('62,5');
  await expect(row(page, 'Riz blanc')).toHaveAccessibleName(/, 62,5 grammes, 97 kilocalories$/);
  await expect(line(page, 'Riz blanc'), 'à l’unité (J2)').toContainText('63 g');
  await row(page, 'Riz blanc').click();
  await expect(quantity(page)).toHaveCount(0);
});

test('J12 changer de mesure garde le poids, même au-delà de 100 mesures', async ({ page }) => {
  const butter = personal('Beurre du marché', { unit: { label: 'noisette', amount: 5 } });
  await openEntry(page, [EGG, [butter, g(600)]]);
  await row(page, 'Beurre du marché').click();
  await page.getByRole('radio', { name: 'noisette' }).click();
  await expect(quantity(page)).toHaveValue('120');
  await expect(line(page, 'Beurre du marché')).toContainText('120 × noisette');
  await expect(line(page, 'Beurre du marché')).toContainText('600 g');
  await page.getByRole('radio', { name: 'g', exact: true }).click();
  await expect(quantity(page)).toHaveValue('600');
});

test('J12 un nombre hors bornes se range avant le changement de mesure, sans jamais passer dans l’autre', async ({ page }) => {
  await openEntry(page, [EGG], {}, 0);
  await quantity(page).fill('500');
  // Sur iPhone, toucher un bouton radio n'enlève pas le focus au champ.
  await page.getByRole('radio', { name: 'g', exact: true }).evaluate((radio: HTMLInputElement) => radio.click());
  await expect(quantity(page)).toHaveValue('5 000'.replace(' ', '\u202f'));
  await expect(line(page, 'Oeuf cru')).toContainText('5\u202f000 g'.replace(' ', '\u00a0'));
});

test('J14 chaque changement est écrit aussitôt : la page rechargée le retrouve', async ({ page }) => {
  await openEntry(page, [EGG, RICE], {}, 1);
  await quantity(page).fill('180');
  await expect(line(page, 'Riz blanc')).toContainText('180 g');
  await page.waitForTimeout(500); // le repli IndexedDB range la base juste après
  await page.reload();
  await expect(line(page, 'Riz blanc')).toContainText('180 g');
});

test('A11 en arrivant avec une ligne, son éditeur est ouvert et visible', async ({ page }) => {
  await openEntry(page, [EGG, RICE, APPLE, UNKNOWN], {}, 3);
  await expect(quantity(page)).toHaveValue('100');
  await expect(quantity(page)).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('radiogroup', { name: 'Mesure' })).toBeInViewport({ ratio: 1 });
});

test('A13 une ligne en ml dit que 1 ml compte pour 1 g ; une ligne en grammes ne dit rien', async ({ page }) => {
  const soup: Line = [personal('Soupe maison', { basis: 'ml' }), { quantity: 250, unit_label: 'ml', unit_amount: 1 }];
  await openEntry(page, [soup, RICE], {}, 0);
  await expect(page.getByText('1 ml compte pour 1 g')).toBeVisible();
  await row(page, 'Riz blanc').click();
  await expect(page.getByText('1 ml compte pour 1 g')).toHaveCount(0);
});

test('J15 supprimer une ligne agit tout de suite ; « Annuler » la remet', async ({ page }) => {
  await openEntry(page, [EGG, RICE, APPLE]);
  await act(page, 'Riz blanc, cuit, sans sel ajouté', 'Supprimer');
  await expect(row(page, 'Riz blanc')).toHaveCount(0);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(line(page, 'Riz blanc')).toContainText('150 g');
});

test('J15 une ligne se supprime aussi par balayage', async ({ page }) => {
  await openEntry(page, [EGG, RICE]);
  await row(page, 'Riz blanc').scrollIntoViewIfNeeded();
  const box = (await line(page, 'Riz blanc').boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 250, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 10, y, { steps: 8 });
  await page.mouse.up();
  await expect(row(page, 'Riz blanc')).toHaveCount(0);
  await expect(quantity(page)).toHaveCount(0);
});

test('J1 retirer la dernière ligne supprime l’entrée et ramène à l’accueil, avec « Annuler »', async ({ page }) => {
  await openEntry(page, [EGG]);
  await act(page, 'Oeuf cru', 'Supprimer');
  await expect(plus(page)).toBeVisible();
  await expect(page.getByLabel('Nom')).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Entrée supprimée');
  await expect(page.getByRole('button', { name: 'Annuler' })).toBeVisible();
});

test('J15 supprimer l’entrée ramène à l’accueil, avec « Annuler »', async ({ page }) => {
  await openEntry(page, [EGG, RICE]);
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(plus(page)).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Entrée supprimée');
  await expect(page.getByRole('button', { name: 'Annuler' })).toBeVisible();
});

test('J18 « Noter à nouveau » l’annonce sans quitter l’entrée', async ({ page }) => {
  await openEntry(page, [EGG, RICE]);
  await page.getByRole('button', { name: 'Noter à nouveau' }).click();
  await expect(page.getByRole('status')).toContainText("Noté aujourd'hui à 13:05.");
  await expect(row(page, 'Riz blanc')).toBeVisible();
});

test('J19 une valeur inconnue s’affiche « ? », et le total dit « au moins »', async ({ page }) => {
  await openEntry(page, [EGG, UNKNOWN]);
  await expect(row(page, 'Riz blanc')).toHaveAccessibleName(/100 grammes, calories inconnues$/);
  await expect(row(page, 'Riz blanc')).toContainText('? kcal'.replace(' ', '\u00a0'));
  await expect(total(page)).toContainText('au moins 140');
  await expect(total(page).getByRole('button', { name: /^Protéines, au moins 13\sg/ })).toBeVisible();
  await expect(total(page).getByRole('button', { name: /^Glucides, 28\sg/ })).toBeVisible();
});

test('partie 16 VoiceOver lit la ligne en toutes lettres', async ({ page }) => {
  await openEntry(page, [EGG, RICE]);
  await expect(row(page, 'Riz blanc')).toHaveAccessibleName('Riz blanc, cuit, sans sel ajouté, 150 grammes, 233 kilocalories');
});

test('A12 un aliment personnel se modifie depuis sa ligne ; sa fiche supprimée, la ligne garde ses valeurs', async ({ page }) => {
  await openEntry(page, [EGG, [personal('Granola maison'), g(50)]]);
  await page.getByRole('button', { name: 'Plus : Oeuf cru' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: "Changer l'aliment" })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', { name: /la fiche/ })).toHaveText(['Corriger la fiche']); // P6 : pas « Modifier »
  await page.keyboard.press('Escape');
  await act(page, 'Granola maison', 'Modifier la fiche');
  await page.getByRole('button', { name: 'Retour' }).click();
  await act(page, 'Granola maison', 'Supprimer la fiche');
  await expect(page.getByText('Les repas déjà notés gardent leurs valeurs.')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await expect(row(page, 'Granola maison')).toContainText('200 kcal'.replace(' ', '\u00a0'));
  // Un menu garde les actions du moment où il s'ouvre : on le rouvre jusqu'à ce que l'écran ait relu la fiche.
  await expect(async () => {
    await page.getByRole('button', { name: 'Plus : Granola maison' }).click();
    const left = await page.getByRole('dialog').getByRole('button').allTextContents();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(left).toContain("Changer l'aliment");
    expect(left.join()).not.toContain('la fiche');
  }).toPass();
});

const pick = async (page: Page, query: string, name: string) => {
  await page.getByLabel('Chercher un aliment').fill(query);
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
};

test('J13 changer l’aliment garde le poids et revient sur la ligne ouverte, même si elle l’était déjà en arrivant', async ({ page }) => {
  await openEntry(page, [EGG, RICE], {}, 0);
  await row(page, 'Riz blanc').click();
  await act(page, 'Oeuf cru', "Changer l'aliment");
  await pick(page, 'pomme', 'Pomme, chair et peau, crue');
  await expect(line(page, 'Pomme')).toContainText('100 g');
  await expect(row(page, 'Oeuf cru')).toHaveCount(0);
  await expect(line(page, 'Pomme').getByLabel('Quantité', { exact: true })).toHaveCount(2); // le groupe et son champ
  await expect(quantity(page)).toHaveValue('100');
});

test('J1 « Ajouter un aliment » complète cette entrée ; l’aliment touché revient avec son éditeur ouvert', async ({ page }) => {
  await openEntry(page, [EGG], {}, 0);
  await page.getByRole('button', { name: 'Ajouter un aliment' }).click();
  await pick(page, 'pomme', 'Pomme, chair et peau, crue');
  await expect(row(page, 'Oeuf cru')).toBeVisible();
  await expect(line(page, 'Pomme').getByLabel('Quantité', { exact: true })).toHaveCount(2);
  await expect(quantity(page)).toHaveCount(1);
  await expect(part(page)).toHaveValue('250'); // deux œufs et une pomme
});

test('J7 section, heure et jour tiennent sur une rangée de pastilles', async ({ page }) => {
  await openEntry(page, [EGG, RICE], { day: '2026-12-23' });
  const tops = [];
  for (const pill of [page.getByRole('button', { name: /^Jour/ }), page.getByLabel('Heure'), page.getByLabel('Section')])
    tops.push((await pill.boundingBox())!.y);
  expect(new Set(tops).size).toBe(1);
});

test('J21 chaque macro dit sa part des calories', async ({ page }) => {
  await openEntry(page, [RICE]);
  await expect(total(page).getByRole('button', { name: /^Glucides, \d+\sg, \d\d\s% des calories$/ })).toBeVisible();
});

test('J23 fibres, sucres et sel de l’entrée, chacun avec son nom', async ({ page }) => {
  await openEntry(page, [RICE, [personal('Sauce maison'), g(10)]]);
  const minors = page.getByRole('group', { name: 'Fibres, sucres et sel' });
  for (const [name, guide] of [['Fibres', 'viser 30 g'], ['Sucres', '100 g au plus'], ['Sel', '5 g au plus']] as const) {
    await expect(minors.getByText(name, { exact: true })).toBeVisible();
    await expect(minors).toContainText(guide.replaceAll(/(\d) g/g, '$1\u00a0g'));
  }
  await expect(minors).toContainText(/au moins/);
});

test('J14 rien à enregistrer : « Terminé » revient à l’accueil', async ({ page }) => {
  await openEntry(page, [EGG, RICE]);
  await page.getByRole('button', { name: 'Terminé' }).click();
  await expect(plus(page)).toBeVisible();
  await expect(page.getByLabel('Nom')).toHaveCount(0);
});

test('P7 P8 un code introuvable : « à compléter », et Chercher, Scanner, Créer ; créer garde le code', async ({ page }) => {
  const CODE = '3000000000001';
  await simulateOff(page);
  await openApp(page, {
    now: `${DAY}T13:05`,
    seed: async (db) => {
      const entryId = await createEntry(db, { day: DAY, time: '12:30' });
      await addPending(db, entryId, CODE);
      await writeState(db, 'draft.decor', { value: 0, layers: [{ id: 1, kind: 'screen', screen: { name: 'entry', entryId } }], day: DAY, leftOn: DAY });
    },
  });
  await expect(row(page, `Produit ${CODE}`)).toHaveAccessibleName(/calories inconnues, à compléter$/);
  await page.context().setOffline(true); // sans réseau, la recherche n'a pas encore eu lieu
  await expect(row(page, `Produit ${CODE}`)).toHaveAccessibleName(/valeurs à venir$/);
  await page.context().setOffline(false);
  const ways = page.getByRole('group', { name: `Compléter Produit ${CODE}` });
  for (const name of ['Chercher', 'Scanner', 'Créer']) await expect(ways.getByRole('button', { name })).toBeVisible();
  await checkScreen(page, 'entree-code');
  await ways.getByRole('button', { name: 'Créer' }).click();
  await expect(page.getByText(`Code-barres ${CODE}`)).toBeVisible();
  const card = page.getByRole('region', { name: 'Aliment' });
  await card.getByLabel('Nom').fill('Biscuits');
  await card.getByLabel('Calories').fill('450');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(row(page, 'Biscuits')).toHaveAccessibleName('Biscuits, 100 grammes, 450 kilocalories');
});

test.describe('à voir', () => {
  test('partie 6 une entrée avec sa photo, puis défilée', async ({ page }) => {
    await openApp(page, { now: `${TODAY}T14:10`, seed: month });
    await plate(page);
    await page.getByRole('main').getByRole('button', { name: /^Poulet, riz/ }).click();
    const photo = page.getByRole('region', { name: 'Repas' }).locator('img[src^=blob]').last(); // la première est la vignette de la barre
    await expect(photo).toBeVisible();
    expect(await photo.evaluate((img) => Math.round(img.getBoundingClientRect().width)), 'une assiette de 296 px').toBe(296);
    await checkScreen(page, 'entree-photo');
    await page.getByRole('button', { name: 'Supprimer', exact: true }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await checkScreen(page, 'entree-photo-bas');
  });
  const LONG = 'Spécialité de fruits, tout type de fruits, sans sucres ajoutés, préemballée, rayon frais, du marché couvert de la ville';
  const spoon = { label: 'cuillère à soupe bien remplie', amount: 15 };
  const states: [name: string, lines: Line[], entry?: Partial<NewEntry>, open?: number][] = [
    ['lignes', [EGG, RICE, APPLE], { portions: 1.5 }],
    ['ouverte', [EGG, [personal('Soupe maison', { basis: 'ml', unit: { label: 'bol', amount: 300 } }), { quantity: 250, unit_label: 'ml', unit_amount: 1 }]], {}, 1],
    ['seule', [EGG]],
    ['inconnue', [EGG, UNKNOWN], {}, 1],
    [
      'longs',
      [[personal(LONG, { unit: spoon }), { quantity: 2.25, unit_label: spoon.label, unit_amount: 15 }], ['18328', g(1250)]],
      { name: `${LONG} et sa boisson`, portions: 12.25 },
      0,
    ],
    ['nom-long', [EGG], { name: `${LONG} et sa boisson` }],
  ];
  for (const [name, ...args] of states)
    test(`partie 6 entrée, ${name}`, async ({ page }) => {
      await openEntry(page, ...args);
      await expect(page.getByRole('button', { name: 'Ajouter un aliment' })).toBeAttached();
      await checkScreen(page, `entree-${name}`);
    });
});
