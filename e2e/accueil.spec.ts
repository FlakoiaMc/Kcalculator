import { expect, test, type Page } from '@playwright/test';
import type { FoodInput } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry, type NewEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';

/** L'accueil : ce qu'il montre d'un jour, et ce qu'il fait d'un toucher. */
const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const now = `${TODAY}T18:40`;
const TARGET = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const LUNCH = 'Oeuf cru, riz blanc, tomate sans précision';

const target = (db: Db, change = {}) => saveTargets(db, { ...TARGET, ...change }, YESTERDAY);

/** Une entrée de fiches Ciqual : [code, grammes]. */
async function eat(db: Db, entry: NewEntry, ...foods: [string, number][]): Promise<number> {
  const id = await createEntry(db, entry);
  for (const [code, quantity] of foods) {
    const food = await db.get<{ id: number }>('SELECT id FROM food WHERE source_code = ?', [code]);
    await addFood(db, id, food!.id, { quantity, unit_label: 'g', unit_amount: 1 });
  }
  return id;
}
/** 396 kcal, P 18, G 54, L 11 : l'exemple du PRD. */
const lunch = (db: Db, day: string, time = '12:30') => eat(db, { day, time }, ['22000', 100], ['9104', 150], ['20385', 120]);

/** Une fiche personnelle, ajoutée à une entrée. */
async function own(db: Db, entryId: number, values: Partial<FoodInput> & { name: string }, quantity = 100) {
  const food = await createFood(db, { ...NOTHING, basis: 'g', unit: null, ...values });
  return addFood(db, entryId, food, { quantity, unit_label: 'g', unit_amount: 1 });
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const card = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
const macros = (page: Page, text: string) =>
  expect(page.getByRole('group', { name: 'Calories et macros' }).getByText(text, { exact: true })).toBeVisible();

test('J9 trois sections toujours, chacune son total et son +, les entrées par heure ; J6 un ancien goûter est dans Midi', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      // Notés dans le désordre ; le premier est un goûter de la V1.
      await eat(db, { day: TODAY, time: '16:00', meal: 'snack', name: 'Riz du soir' }, ['9104', 100]);
      await lunch(db, TODAY);
      await eat(db, { day: TODAY, time: '08:10', name: 'Riz au lait', needs_review: 1 }, ['9104', 100]);
      await db.run('UPDATE entry SET needs_review = 1 WHERE name = ?', ['Riz au lait']);
    },
  });
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Matin', 'Midi', 'Soir']);
  await expect(button(page, /^Ajouter au (matin|midi|soir)$/)).toHaveCount(3);
  const meals = page.getByRole('listitem').getByRole('button', { name: /kilocalories/ });
  await expect(meals).toHaveCount(3);
  for (const [i, text] of ['Riz au lait', LUNCH, 'Riz du soir'].entries()) await expect(meals.nth(i)).toHaveAccessibleName(new RegExp(`^${text}, `));
  await expect(meals.first()).toContainText('≈');
  await expect(page.locator('section').nth(1)).toHaveText(/^Midi551\skcal/);
  await expect(card(page, 'Riz au lait')).toHaveAccessibleName(/^Riz au lait, 08:10, 155 kilocalories, quantités à vérifier$/);
  await checkScreen(page, 'accueil-normal');
  await card(page, LUNCH).click();
  await expect(button(page, 'Retour')).toBeVisible();
});

test('J11 toucher le grand chiffre bascule reste et mangé, macros comprises ; le choix survit au rechargement', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await lunch(db, TODAY)) });
  await expect(button(page, '1 961 − 396')).toBeVisible();
  await macros(page, '174 g');
  await button(page, '1 565 kcal restantes').click();
  await expect(button(page, '396 kcal mangées')).toBeVisible();
  await macros(page, '18 / 192 g');
  await macros(page, '54 / 136 g');
  await macros(page, '11 / 72 g');
  await page.reload();
  await button(page, '396 kcal mangées').click();
  await expect(button(page, '1 565 kcal restantes')).toBeVisible();
  await button(page, '1 961 − 396').click();
  await expect(page.getByRole('region', { name: 'Cibles' })).toBeVisible();
});

test('J19 chaque nombre compte ses propres inconnues ; « 1 ligne à compléter » ouvre l’entrée', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      const id = await lunch(db, TODAY);
      await own(db, id, { name: 'Barre du placard', protein: 10, carbs: 20 });
      await eat(db, { day: TODAY, time: '08:00' }, ['9104', 100]);
      await own(db, await createEntry(db, { day: TODAY, time: '16:30' }), { name: 'Biscuit', kcal: 100 });
    },
  });
  await expect(button(page, 'au plus 1 310 kcal restantes')).toBeVisible();
  await expect(card(page, LUNCH)).toHaveAccessibleName(`${LUNCH}, 12:30, au moins 396 kilocalories`);
  await expect(card(page, LUNCH)).toContainText(/Protéines 28\sg\s*Glucides 74\sg\s*Lipides au moins 11\sg/);
  await expect(card(page, 'Biscuit')).toContainText(/Protéines \?\sg\s*Glucides \?\sg\s*Lipides \?\sg/);
  await expect(page.locator('section').nth(1)).toHaveText(/^Midiau moins 496\skcal/);
  await expect(page.getByRole('group', { name: 'Calories et macros' }).getByText('au plus', { exact: true })).toHaveCount(4); // calories comprises
  await checkScreen(page, 'accueil-inconnue');
  await button(page, '1 ligne à compléter').click();
  await expect(button(page, 'Retour')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Quantité' })).toBeVisible();
});

/** Ce qui reste, en px, entre l'encre du mot au-dessus du grand chiffre et le bord intérieur des blocs : un arc de 113 de rayon pour 326 de large. */
const roomAbove = (page: Page, word: string) =>
  page.getByRole('main').locator('[data-gauge]').first().getByText(word, { exact: true }).evaluate((el) => {
    const arc = document.querySelector('svg[data-blocks]')!.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = range.getBoundingClientRect();
    const pen = document.createElement('canvas').getContext('2d')!;
    const { fontWeight, fontSize, fontFamily } = getComputedStyle(el); // « font », elle, est vide dès que les chiffres s'alignent
    pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
    const { fontBoundingBoxAscent, actualBoundingBoxAscent } = pen.measureText(el.textContent!);
    const [unit, middle] = [arc.width / 326, arc.left + arc.width / 2];
    const side = Math.max(middle - box.left, box.right - middle);
    return 113 * unit - Math.hypot(side, arc.top + 153 * unit - (box.top + fontBoundingBoxAscent - actualBoundingBoxAscent));
  });

test('J32 J19 E5 « au plus » et « au moins » restent sous les blocs de la jauge, à 320 px comme en grand texte', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      await db.run("UPDATE target_period SET from_day = '2026-12-01'");
      // Trois chiffres : le nombre le plus haut. 565 de reste, 396 mangées, 120 de trop.
      for (const [day, grams] of [[TODAY, 1396], [YESTERDAY, 396], ['2026-12-22', 2081]] as const) {
        const id = await createEntry(db, { day, time: '12:30' });
        await own(db, id, { name: 'Plat témoin', kcal: 100, protein: 5, carbs: 11, fat: 4 }, grams);
        await own(db, id, { name: 'Reste sans étiquette' });
      }
    },
  });
  const check = async (phrase: string, word: string) => {
    await expect(button(page, phrase)).toBeVisible();
    for (const [width, text] of [[320, 100], [375, 100], [375, 200], [390, 100], [390, 200]] as const) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate((text) => (document.documentElement.style.fontSize = `${(17 * text) / 100}px`), text);
      await expect.poll(() => roomAbove(page, word), `${phrase}, ${width} px, texte à ${text} %`).toBeGreaterThan(0);
    }
  };
  await check('au plus 565 kcal restantes', 'au plus');
  await button(page, /^mardi 22 décembre/).click();
  await check('au moins 120 kcal de trop', 'au moins');
  await button(page, /^mercredi 23 décembre/).click();
  await button(page, 'au plus 1 565 kcal restantes').click();
  await check('au moins 396 kcal mangées', 'au moins');
});

test('E4 J26 budget dépassé : « de trop » et des hachures, sur la jauge comme sur les anneaux ; jamais de rouge', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db, { kcal: 276, protein: 10, carbs: 41, fat: 8 });
      await lunch(db, TODAY);
    },
  });
  await expect(button(page, '120 kcal de trop')).toBeVisible();
  await macros(page, '8 g');
  await expect(page.getByText('de trop', { exact: true })).toHaveCount(3); // les trois macros
  await expect(page.locator('[data-blocks]').first()).toHaveAttribute('data-blocks', /over$/);
  // Un motif de hachures par dessin qui dépasse : la jauge et les trois anneaux.
  await expect(page.getByRole('group', { name: 'Calories et macros' }).locator('pattern')).toHaveCount(4);
  await checkScreen(page, 'accueil-depasse');
});

test('partie 6 sans cible : ce qui est mangé, et « Choisir mes cibles »', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await lunch(db, TODAY)) });
  await expect(button(page, '396 kcal mangées')).toBeVisible();
  await macros(page, '18 g');
  await checkScreen(page, 'accueil-sans-cible');
  await button(page, 'Choisir mes cibles').click();
  await expect(page.getByRole('region', { name: 'Cibles' })).toBeVisible();
});

test('J17 « Copier d’hier » remplit un jour vide, s’annule, et ne se propose que si la veille a une entrée', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      await lunch(db, YESTERDAY);
      await eat(db, { day: YESTERDAY, time: '08:00' }, ['9104', 100]);
    },
  });
  await expect(page.getByText('Rien noté', { exact: true })).toBeVisible();
  await expect(button(page, '1 961 kcal restantes')).toBeVisible();
  await checkScreen(page, 'accueil-vide');
  await button(page, "Copier d'hier").click();
  await expect(page.getByText('2 entrées copiées')).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveText([/08:00/, /12:30/]);
  await button(page, 'Annuler').click();
  await expect(page.getByText('Rien noté', { exact: true })).toBeVisible();
  await button(page, /^mardi 22 décembre/).click();
  await expect(title(page)).toHaveText('mardi 22 décembre');
  await expect(page.getByText('Rien noté', { exact: true })).toHaveCount(0); // seul aujourd'hui a une section du moment (J34)
  await expect(button(page, "Copier d'hier")).toHaveCount(0);
});

test('J18 l’appui long note à nouveau, aujourd’hui et à l’heure du moment, sans quitter le jour affiché', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await lunch(db, YESTERDAY)) });
  await button(page, /^mercredi 23 décembre/).click();
  await expect(title(page)).toHaveText('Hier');
  await card(page, LUNCH).click({ delay: 600 });
  await button(page, 'Noter à nouveau').click();
  await expect(page.getByText(/^Noté aujourd'hui à 18:4\d\.$/)).toBeVisible();
  await expect(title(page)).toHaveText('Hier');
  await button(page, /^jeudi 24 décembre/).click();
  await expect(page.locator('section').nth(2)).toHaveText(/^Soir396\skcal.*18:4/);
});

test('J15 ⋯ supprime une entrée tout de suite ; « Annuler » la rétablit', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await lunch(db, TODAY)) });
  await button(page, `Plus : ${LUNCH}`).click();
  await button(page, 'Supprimer').click();
  await expect(page.getByText('Entrée supprimée')).toBeVisible();
  await expect(button(page, '1 961 kcal restantes')).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(button(page, '1 565 kcal restantes')).toBeVisible();
  await expect(card(page, LUNCH)).toBeVisible();
});

test('J10 changer de jour change le titre, les chiffres et le journal ensemble', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await lunch(db, YESTERDAY)) });
  await expect(title(page)).toHaveText("Aujourd'hui");
  // Chaque état affiché, même un instant : le titre, puis le grand chiffre et le nombre d'entrées.
  await page.evaluate(() => {
    const seen = ((window as unknown as { seen: string[] }).seen = [] as string[]);
    const look = () => {
      const number = document.querySelector('main button[style]')?.getAttribute('aria-label')?.replace(/\s/g, ' ');
      seen.push([document.querySelector('h1')?.textContent, number, document.querySelectorAll('main li').length].join(' | '));
    };
    new MutationObserver(look).observe(document.querySelector('main')!, { subtree: true, childList: true, characterData: true, attributes: true });
  });
  await button(page, /^mercredi 23 décembre/).click();
  await expect(card(page, LUNCH)).toBeVisible();
  const seen = await page.evaluate(() => [...new Set((window as unknown as { seen: string[] }).seen)]);
  const allowed = ["Aujourd'hui | 1 961 kcal restantes | 0", 'Hier | 1 565 kcal restantes | 1'];
  expect(seen.filter((state) => !allowed.includes(state))).toEqual([]);
  expect(seen).toContain(allowed[1]);
  // Le titre ouvre le calendrier.
  await button(page, 'Hier').click();
  await page.getByRole('dialog').getByRole('button', { name: 'mardi 1er décembre' }).click();
  await expect(title(page)).toHaveText('mardi 1er décembre');
});

test('J24 un jour à venir n’a ni anneau, ni jugement, même avec un repas noté d’avance', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db, { kcal: 396, protein: 20, carbs: 54, fat: 11 });
      await lunch(db, YESTERDAY);
      await lunch(db, '2026-12-25');
    },
  });
  await expect(button(page, 'mercredi 23 décembre, dans le budget').locator('svg')).toHaveCount(1);
  for (const day of ['vendredi 25 décembre, déjà noté', 'samedi 26 décembre, rien noté']) {
    await expect(button(page, day)).toBeVisible();
    await expect(button(page, day).locator('svg')).toHaveCount(0);
  }
  // Demain devenu aujourd'hui, le même repas a son anneau.
  await page.clock.setSystemTime(new Date('2026-12-25T07:00'));
  await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
  await expect(button(page, 'vendredi 25 décembre, dans le budget').locator('svg')).toHaveCount(1);
});

test('D5 au retour au premier plan le lendemain, l’accueil passe à aujourd’hui', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await lunch(db, TODAY)) });
  await expect(card(page, LUNCH)).toBeVisible();
  await page.clock.setSystemTime(new Date('2026-12-25T07:00'));
  await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Rien noté', { exact: true })).toBeVisible();
  await expect(title(page)).toHaveText("Aujourd'hui");
  await expect(button(page, /^vendredi 25 décembre/)).toHaveAttribute('aria-pressed', 'true');
});

test('partie 16 des noms très longs et de grands nombres tiennent à l’écran', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db, { kcal: 12000, protein: 900, carbs: 1065, fat: 460 });
      const name = 'Gratin dauphinois de ma tante aux pommes de terre anticonstitutionnellement fondantes, deuxième service';
      const id = await eat(db, { day: TODAY, time: '12:30', name, needs_review: 1 }, ['9104', 3000]);
      await db.run('UPDATE entry SET needs_review = 1');
      await own(db, id, { name: 'Crème', fat: 30 }, 300);
      await db.run('UPDATE entry SET needs_review = 1');
    },
  });
  await expect(page.getByText(/fondantes, deuxième service/)).toBeVisible();
  await checkScreen(page, 'accueil-long');
});

test('J34 seule la section du moment, vide, propose « Ajouter » ; elle suit l’horloge', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T10:58`, seed: async (db) => void (await target(db)) });
  const next = (section: number) => page.locator('main section').nth(section).getByText('Rien noté', { exact: true });
  await expect(next(0)).toBeVisible();
  await expect(page.getByText('Rien noté', { exact: true })).toHaveCount(1);
  await page.clock.runFor('03:00');
  await expect(next(1)).toBeVisible();
  await expect(next(0)).toHaveCount(0);
  await page.locator('main section').nth(1).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Midi' })).toBeChecked();
});

test('J34 « Ajouter » et « Recettes sous 1 961 kcal » arrivent ensemble : rien ne bouge à l’ouverture', async ({ page }) => {
  await page.addInitScript(() => {
    const widths = new Set<number>();
    Object.assign(window, { widths });
    const look = () => {
      const add = [...document.querySelectorAll('main section button')].find(({ textContent }) => textContent === 'Ajouter');
      if (add) widths.add(Math.round(add.getBoundingClientRect().width));
      setTimeout(look, 4);
    };
    look();
  });
  await openApp(page, { now, seed: async (db) => void (await target(db)) });
  await expect(button(page, /^Recettes sous 1\s961\skcal$/)).toBeVisible();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { widths: Set<number> }).widths.size)).toBe(1);
});

test('J31 le + d’une section ouvre l’ajout sur elle, à son heure ; celui des onglets, sur celle du moment', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:32`, seed: async (db) => void (await target(db)) });
  await plus(page).click();
  await expect(page.getByRole('radio', { name: 'Midi' })).toBeChecked();
  await page.keyboard.press('Escape');
  await button(page, 'Ajouter au matin').click();
  await expect(page.getByRole('radio', { name: 'Matin' })).toBeChecked();
  await page.getByRole('searchbox').fill('riz blanc');
  await button(page, 'Ajouter Riz blanc, cuit, sans sel ajouté').click();
  await expect(page.getByRole('button', { name: /^1 aliment ·/ })).toBeVisible();
  await button(page, 'Terminé').click();
  await expect(page.locator('section').first()).toHaveText(/^Matin.*08:00/);
});

test('J31 changer de section dans la feuille garde ce qui est déjà ajouté et le range, à son heure', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:32`, seed: async (db) => void (await target(db)) });
  await button(page, 'Ajouter au matin').click();
  await page.getByRole('searchbox').fill('riz blanc');
  await button(page, 'Ajouter Riz blanc, cuit, sans sel ajouté').click();
  await expect(page.getByRole('button', { name: /^1 aliment ·/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Soir' }).click();
  await page.getByRole('searchbox').fill('tomate');
  await button(page, /^Ajouter Tomate sans précision, crue/).click();
  await expect(page.getByRole('button', { name: /^2 aliments ·/ })).toBeVisible();
  await button(page, 'Terminé').click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.locator('section').nth(2)).toHaveText(/^Soir.*19:30/);
});

test('J33 défilé, un bandeau garde les calories et les trois macros en haut ; le toucher remonte', async ({ page }) => {
  const full = async (db: Db) => {
    await target(db);
    for (const time of ['08:00', '09:00', '12:30', '13:30', '14:30']) await lunch(db, TODAY, time);
  };
  await openApp(page, { now, seed: full });
  const band = page.getByRole('button', { name: /^Aujourd'hui, il te reste/ });
  await expect(button(page, '120 kcal de trop')).toHaveCount(0);
  await expect(band).toHaveCount(0); // caché, il ne se dit pas non plus
  const scroller = page.locator('main [data-scroll]');
  await scroller.evaluate((el) => (el.scrollTop = 420));
  await expect(page.getByRole('button', { name: /^Aujourd'hui.*17\s?kcal de trop/ })).toBeVisible(); // 5 × 395,54 = 1 978
  await expect(page.getByRole('button', { name: /^Aujourd'hui/ }).last()).toContainText(/Protéines.*Glucides.*\+\s\d+\sg.*Lipides/);
  await page.getByRole('button', { name: /kcal de trop/ }).last().click();
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(0);
  await expect(page.getByRole('button', { name: /^Aujourd'hui.*kcal de trop/ })).toHaveCount(0);
});

test('J33 un autre jour, son nom ; sur la seconde page aussi, le bandeau vient', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      for (const time of ['08:00', '12:30', '13:30', '19:30']) await lunch(db, YESTERDAY, time);
    },
  });
  await button(page, /^mercredi 23 décembre/).click();
  await button(page, /^Page suivante/).click();
  await expect(button(page, /^Score du jour : /)).toBeInViewport({ ratio: 1 });
  await page.locator('main [data-scroll]').evaluate((el) => (el.scrollTop = 420));
  await expect(page.getByRole('button', { name: /^Hier\s+379\s+kcal restantes/ })).toBeVisible(); // 1 961 − 1 582
});

test('E1 l’appli reste claire quand l’iPhone est en sombre ; E6 quatre onglets', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openApp(page, { now, seed: async (db) => void (await target(db)) });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(250, 247, 242)');
  await expect(page.getByRole('navigation').getByRole('button')).toHaveText(['Accueil', 'Recettes', 'Analyse', 'Réglages']);
  // Les noms gardent leur taille quand le texte grossit.
  const size = () => page.getByRole('navigation').getByText('Réglages').evaluate((el) => getComputedStyle(el).fontSize);
  const before = parseFloat(await size());
  await page.evaluate(() => (document.documentElement.style.fontSize = '34px'));
  expect(parseFloat(await size())).toBeLessThan(before + 2);
});
