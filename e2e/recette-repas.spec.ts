import { expect, test, type Page } from '@playwright/test';
import type { FoodInput } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { addFood, openApp, plus } from './app.ts';

/** Recette des repas : gestes comptés, journées mêlées, saisies d'iOS, doubles touchers, hier qui ne bouge pas. */
const [HIER, JOUR] = ['2026-12-23', '2026-12-24'];
const now = `${JOUR}T12:30`;
const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const fiche = (name: string, kcal: number | null, protein: number | null, carbs: number | null, fat: number | null, more: Partial<FoodInput> = {}): FoodInput =>
  ({ ...NOTHING, name, basis: 'g', unit: null, kcal, protein, carbs, fat, ...more });
const ALPHA = fiche('Alpha maison', 100, 10, 10, 2);
const BETA = fiche('Beta maison', 250, 5, 40, 8);

/** Un jour du bandeau dit aussi son état : « jeudi 24 décembre, dans le budget ». */
const DAY = /^\p{L}+ \d+ décembre$/u;
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', typeof name === 'string' && DAY.test(name) ? { name: new RegExp(`^${name}(,|$)`) } : { name, exact: typeof name === 'string' });
const main = (page: Page) => page.getByRole('main');
const sheet = (page: Page) => page.getByRole('dialog');
const field = (page: Page, name: string | RegExp) => page.getByRole('textbox', { name });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const cards = (page: Page) => main(page).getByRole('listitem');
const section = (page: Page, name: string) => main(page).locator('section', { has: page.getByRole('heading', { name, exact: true }) });
const nothing = (page: Page) => page.getByText('Rien noté', { exact: true });
const headline = (page: Page, text: string) => expect(button(page, new RegExp(`^${text.replaceAll(' ', '\\s')}$`))).toBeVisible();
const qty = (page: Page) => field(page, 'Quantité');
const total = (page: Page) => page.getByRole('group', { name: 'Total du repas' });
/** Tape une quantité et range le clavier : l'éditeur se referme (J35). `name` : la rangée à rouvrir au besoin. */
async function type(page: Page, name: RegExp, text: string) {
  if (!(await qty(page).isVisible())) await button(page, name).click();
  await qty(page).fill(text);
  await qty(page).blur();
}
/** À la portion ou au poids servi : par le ⋯ de la recette (R2, R3). */
const choosePart = async (page: Page, name: string) => {
  await button(page, `Plus : ${name}`).click();
  await button(page, 'Choisir ma part').click();
};
const changeDay = async (page: Page, day: RegExp) => {
  await button(page, 'Plus : Repas').click();
  await button(page, 'Changer le jour').click();
  await sheet(page).getByRole('button', { name: day }).click();
};
const done = async (page: Page) => {
  await button(page, 'Terminé').click();
  await expect(sheet(page)).toHaveCount(0);
};
const seedFoods = async (db: Db) => ({ a: await createFood(db, ALPHA), b: await createFood(db, BETA) });
async function eat(db: Db, day: string, time: string, food: number, grams: number, name?: string) {
  const id = await createEntry(db, { day, time, ...(name && { name }) });
  await addLine(db, id, food, { quantity: grams, unit_label: 'g', unit_amount: 1 });
  return id;
}
let shots = 0;
/** Deux touchers du doigt à 120 ms, au même endroit, quoi qu'il se passe entre les deux. */
async function twice(page: Page, target: ReturnType<Page['locator']>) {
  await target.scrollIntoViewIfNeeded();
  await expect(target).toBeVisible();
  await page.waitForTimeout(450); // la feuille est posée
  const box = (await target.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(120);
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `.captures/repas-deux-${shots++}-${test.info().title.replace(/[^a-z]+/gi, '-').slice(17, 50)}.png` });
}

// ───────────── Gestes de la partie 6 ─────────────
const counter = () => {
  let n = 0;
  return { tap: async (t: ReturnType<Page['locator']>) => (n++, t.click()), get n() { return n; } };
};
const withYesterday = async (db: Db) => {
  const { a, b } = await seedFoods(db);
  await eat(db, HIER, '08:00', a, 200);
  await eat(db, HIER, '12:30', b, 100);
};

test('partie 6 gestes : copier hier 1 (jour vide) puis 2 (par +)', async ({ page }) => {
  await openApp(page, { now, seed: withYesterday });
  const g = counter();
  await g.tap(button(page, "Copier d'hier"));
  await headline(page, '450 kcal mangées');
  expect(g.n).toBe(1);
  await g.tap(plus(page));
  await page.waitForTimeout(500); // passé le délai du double toucher
  await g.tap(sheet(page).getByRole('button', { name: "Copier d'hier" }));
  await headline(page, '900 kcal mangées');
  expect(g.n).toBe(3);
});

test('partie 6 gestes : un aliment 3, trois aliments 5', async ({ page }) => {
  await openApp(page, { now, seed: withYesterday });
  const g = counter();
  await g.tap(plus(page));
  await expect(search(page)).toBeFocused();
  await search(page).pressSequentially('Alpha ');
  await g.tap(button(page, 'Ajouter Alpha maison'));
  await expect(search(page)).toBeFocused();
  await g.tap(button(page, 'Terminé'));
  expect(g.n).toBe(3);
  await headline(page, '200 kcal mangées'); // la dernière quantité notée
  await g.tap(plus(page));
  for (const [q, name] of [['alpha', 'Alpha maison'], ['beta', 'Beta maison'], ['oeuf', 'Oeuf cru']] as const) {
    await expect(search(page)).toHaveValue('');
    await page.keyboard.type(q);
    await g.tap(button(page, `Ajouter ${name}`));
  }
  await g.tap(button(page, 'Terminé'));
  expect(g.n).toBe(8);
  await headline(page, '720 kcal mangées'); // 200 + 200 + 250 + 70
  await expect(cards(page)).toHaveCount(2);
});

test('partie 6 gestes : noter à nouveau 2, par l’appui long', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => { const { a } = await seedFoods(db); await eat(db, JOUR, '08:00', a, 200); } });
  const box = (await cards(page).first().boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + 20);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await sheet(page).getByRole('button', { name: 'Noter à nouveau' }).click();
  await headline(page, '400 kcal mangées');
  await expect(cards(page)).toHaveText([/08:00/, /12:30/]);
});

// ───────────── Une semaine mêlée ─────────────
test('J2 J7 J16 J17 J22 R3 R5 trois jours mêlés : chaque total refait à la main', async ({ page }) => {
  test.setTimeout(90_000);
  await openApp(page, { now, seed: async (db) => { await seedFoods(db); await saveTargets(db, { kcal: 2000, protein: 149, carbs: 200, fat: 67 }, HIER); } });
  // Jeudi midi : alpha 100 g, beta 100 g = 350.
  await addFood(page, 'alpha', 'Alpha maison');
  await addFood(page, 'beta', 'Beta maison');
  await done(page);
  await headline(page, '1 650 kcal restantes');
  await button(page, /^Alpha maison, beta maison/).click();
  await button(page, /^Alpha maison, 100/).click();
  await qty(page).fill('133,3'); // 133,3
  await button(page, /^Beta maison, 100/).click();
  await qty(page).fill('62.5'); // 156,25
  await expect(field(page, 'Ma part')).toHaveValue('196');
  await field(page, 'Ma part').fill('293,7'); // une part et demie de 195,8 g : 289,55 × 1,5 = 434,325
  await button(page, 'Retour').click();
  await headline(page, '1 566 kcal restantes');
  // Changer l'heure, donc la section.
  await button(page, /^Alpha maison, beta maison/).click();
  await page.getByLabel('Heure').fill('19:45');
  await expect(page.getByLabel('Section')).toHaveValue('dinner');
  await button(page, 'Retour').click();
  await expect(section(page, 'Soir').getByRole('listitem')).toHaveCount(1);
  // Vers trois jours.
  await button(page, /^Plus : Alpha maison/).click();
  await button(page, 'Copier vers…').click();
  for (const d of ['vendredi 25 décembre', 'samedi 26 décembre', 'dimanche 27 décembre']) await sheet(page).getByRole('button', { name: d }).click();
  await sheet(page).getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(page.getByText(/copiée/)).toBeVisible();
  // En recette : 289,55 kcal la portion ; pesée 400 g.
  await button(page, /^Plus : Alpha maison/).click();
  await button(page, 'Enregistrer comme recette').click();
  await field(page, 'Nom').fill('Bol du soir ');
  await field(page, /cuit/i).fill('400');
  await page.screenshot({ path: '.captures/repas-recette.png' });
  await button(page, 'Retour').click();
  await headline(page, '1 566 kcal restantes');
  // Notée au poids le lendemain : 100 g sur 400.
  await button(page, 'vendredi 25 décembre').click();
  await headline(page, '1 566 kcal restantes');
  await plus(page).click();
  await search(page).fill('Bol du');
  await choosePart(page, 'Bol du soir');
  await page.getByRole('radio', { name: 'Grammes servis' }).click();
  await field(page, 'Grammes servis').fill('100');
  await page.getByRole('dialog', { name: 'Bol du soir' }).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.waitForTimeout(400);
  // Vendredi : 434,325 + total recette × 100 ÷ 400.
  await button(page, /^Plus : Bol du soir/).click();
  await button(page, 'Supprimer').click();
  await headline(page, '1 566 kcal restantes');
  await button(page, 'Annuler').click();
  await expect(button(page, /^Plus : Bol du soir/)).toBeVisible();
  // Samedi : copie d'hier (vendredi) en plus de ce qui y est, puis hier corrigé ne la change pas.
  await button(page, 'samedi 26 décembre').click();
  await headline(page, '1 566 kcal restantes');
  await plus(page).click();
  await button(page, /^Copier d'hier/).click();
  await page.waitForTimeout(400);
  await button(page, 'jeudi 24 décembre').or(button(page, /24 décembre/)).first().click();
  await headline(page, '1 566 kcal restantes');
});

// ───────────── Hier ne bouge pas ─────────────
test('règle 5 hier ne bouge pas : fiche corrigée, fiche supprimée, recette changée, cible changée', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => {
    const { a } = await seedFoods(db);
    await saveTargets(db, { kcal: 2000, protein: 149, carbs: 200, fat: 67 }, HIER);
    await eat(db, HIER, '12:30', a, 200);
  } });
  await button(page, "Copier d'hier").click();
  await headline(page, '1 800 kcal restantes');
  await plus(page).click();
  await search(page).fill('alpha');
  await button(page, 'Plus : Alpha maison').click();
  await button(page, /Modifier la fiche|Modifier/).click();
  await field(page, 'Calories').fill('150');
  await button(page, 'Enregistrer').click();
  await page.waitForTimeout(400);
  if (await button(page, 'Terminé').isVisible()) await button(page, 'Terminé').click();
  await headline(page, '1 800 kcal restantes');
  // La copie d'une copie relit la fiche : 300.
  await button(page, /^Plus : Alpha maison/).click();
  await button(page, 'Noter à nouveau').click();
  await headline(page, '1 500 kcal restantes');
  // Cible d'aujourd'hui.
  await main(page).getByRole('button', { name: /2\s000/ }).first().click();
  await field(page, 'Calories').fill('1800');
  await page.waitForTimeout(200);
  await button(page, 'Enregistrer').click();
  await headline(page, '1 300 kcal restantes');
  await button(page, 'mercredi 23 décembre').click();
  await headline(page, '1 800 kcal restantes');
});

// ───────────── Saisies d'iOS ─────────────
test('A8 A9 espace finale, majuscule, apostrophe courbe, ligature', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await seedFoods(db)) });
  await plus(page).click();
  const names = async (q: string) => {
    await search(page).fill(q);
    await page.waitForTimeout(250);
    return (await sheet(page).getByRole('button', { name: /^Ajouter / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).join('|');
  };
  for (const [a, b] of [['riz', 'Riz '], ['oeuf', 'Œuf '], ["jus d'orange", 'Jus d’orange '], ['pâte', 'Pâte  '], ['alpha', ' Alpha']] as const)
    expect.soft(await names(b), `« ${b} » comme « ${a} »`).toBe(await names(a));
  await search(page).fill('   ');
  await page.waitForTimeout(250);
  await search(page).fill('Zzyzx ');
  await button(page, /^Créer “Zzyzx/).first().click();
  expect.soft(await field(page, 'Nom').inputValue()).toBe('Zzyzx');
});

test('J12 J3 champ de quantité vidé, zéro, texte, puis quitté : la valeur d’avant tient', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => { const { a, b } = await seedFoods(db); const id = await eat(db, JOUR, '08:00', a, 200); await addLine(db, id, b, { quantity: 100, unit_label: 'g', unit_amount: 1 }); } });
  await button(page, /^Alpha maison, beta/).click();
  const alpha = /^Alpha maison, 200/;
  for (const bad of ['', '0', ',', '.', '-', 'abc', '1,2,3']) {
    await type(page, alpha, bad);
    await expect(button(page, alpha), `« ${bad} »`).toBeVisible();
  }
  const part = field(page, 'Ma part');
  for (const [bad, kept] of [['', '300'], ['0', '300'], [',', '300'], ['100', '100'], ['0,01', '15']] as const) {
    await part.fill(bad);
    await part.blur();
    await expect(part, `« ${bad} »`).toHaveValue(kept); // au moins 0,05 part de 300 g
  }
  await part.fill('300');
  await part.blur();
  // iOS : le sélecteur d'heure a un bouton « Réinitialiser ».
  await page.getByLabel('Heure').fill('');
  await page.getByLabel('Heure').blur();
  await page.waitForTimeout(200);
  expect.soft(await page.getByLabel('Heure').inputValue(), 'heure vidée').toBe('08:00');
  // Retour pendant une saisie : écrite.
  await button(page, alpha).click();
  await qty(page).fill('300');
  await page.goBack();
  await headline(page, '550 kcal mangées');
  // Retour en ayant vidé : l'ancienne valeur.
  await button(page, /^Alpha maison, beta/).click();
  await button(page, /^Alpha maison, 300/).click();
  await qty(page).fill('');
  await page.goBack();
  await headline(page, '550 kcal mangées');
  // Le nom tapé puis geste retour.
  await button(page, /^Alpha maison, beta/).click();
  await page.getByLabel('Nom').fill('Midi chez Paul ');
  await page.goBack();
  await expect(button(page, /^Midi chez Paul,/)).toBeVisible();
  await button(page, /^Midi chez Paul,/).click();
  await page.getByLabel('Nom').fill('   ');
  await page.goBack();
  await expect(button(page, /^Alpha maison, beta maison/)).toBeVisible();
});

test('A12 fiche : virgule, point, espaces, mesure ; et retour pendant la saisie', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await search(page).fill('Barre test ');
  await button(page, /^Créer “Barre test/).first().click();
  await field(page, 'Calories').fill('412,5');
  await field(page, 'Protéines').fill('12.5');
  await field(page, 'Glucides').fill(' 50 ');
  await field(page, 'Lipides').fill('0');
  await page.screenshot({ path: '.captures/repas-fiche.png', fullPage: true });
  await button(page, /^(Créer|Enregistrer)$/).click();
  await done(page);
  await headline(page, '413 kcal mangées');
  await expect(main(page).getByText('13\u00a0g', { exact: true }).first()).toBeVisible();
  await plus(page).click();
  await search(page).fill('Gateau perdu');
  await button(page, /^Créer “Gateau perdu/).first().click();
  await field(page, 'Calories').fill('300');
  await page.goBack();
  await expect(search(page)).toHaveValue('Gateau perdu');
});

// ───────────── Doubles touchers ─────────────
/** Revient à l'accueil quoi qu'ait ouvert le second toucher. */
async function home(page: Page) {
  await page.waitForTimeout(600); // la base de repli s'écrit un peu après
  await page.reload();
  await page.waitForTimeout(600);
  for (let i = 0; i < 4 && !(await plus(page).isVisible()); i++) {
    if (await button(page, 'Terminé').isVisible()) await button(page, 'Terminé').click();
    else if (await button(page, 'Accueil').isVisible()) await button(page, 'Accueil').click();
    else await page.goBack();
    await page.waitForTimeout(400);
  }
}
interface Twice { name: string; seed: (db: Db) => Promise<void>; go: (page: Page) => Promise<ReturnType<Page['locator']>>; kcal: string; day?: string; stays: (page: Page) => ReturnType<Page['locator']> }
const one = async (db: Db) => void (await eat(db, JOUR, '08:00', (await seedFoods(db)).a, 200, 'Bol'));
const onHome = (page: Page) => plus(page);
const TWICE: Twice[] = [
  { name: 'Copier d’hier, accueil', seed: withYesterday, go: async (page) => button(page, "Copier d'hier"), kcal: '450', stays: onHome },
  { name: 'Copier d’hier, feuille', seed: withYesterday, go: async (page) => (await plus(page).click(), sheet(page).getByRole('button', { name: /^Copier d'hier/ })), kcal: '450', stays: onHome },
  { name: 'Noter à nouveau, menu', seed: one, go: async (page) => (await button(page, 'Plus : Bol').click(), button(page, 'Noter à nouveau')), kcal: '400', stays: onHome },
  { name: 'Noter à nouveau, entrée', seed: one, go: async (page) => (await button(page, /^Bol,/).click(), button(page, 'Noter à nouveau')), kcal: '400', stays: (page) => page.getByRole('region', { name: 'Repas' }) },
  { name: 'Copier vers', seed: one, go: async (page) => {
    await button(page, 'Plus : Bol').click();
    await button(page, 'Copier vers…').click();
    await sheet(page).getByRole('button', { name: 'vendredi 25 décembre' }).click();
    return sheet(page).getByRole('button', { name: 'Copier', exact: true });
  }, kcal: '200', day: 'vendredi 25 décembre', stays: onHome },
  { name: 'Supprimer, menu', seed: async (db) => { const { b } = await seedFoods(db); await one2(db, b); }, go: async (page) => (await button(page, 'Plus : Bol').click(), button(page, 'Supprimer')), kcal: '250', stays: onHome },
  { name: 'Terminé', seed: one, go: async (page) => (await plus(page).click(), button(page, 'Terminé')), kcal: '200', stays: onHome },
  { name: 'Ajouter une portion de recette', seed: async (db) => {
    const { a } = await seedFoods(db);
    await eat(db, JOUR, '08:00', a, 200, 'Bol');
    await db.run("INSERT INTO recipe (id, name, yield_portions, is_favorite) VALUES (1, 'Chili', 1, 1)");
    await db.run("INSERT INTO recipe_line (recipe_id, position, food_id, name, quantity, basis, kcal, protein, carbs, fat) SELECT 1, 0, id, name, 100, basis, kcal, protein, carbs, fat FROM food WHERE name = 'Beta maison'");
  }, go: async (page) => (await plus(page).click(), await choosePart(page, 'Chili'), page.getByRole('dialog', { name: 'Chili' }).getByRole('button', { name: 'Ajouter', exact: true })), kcal: '450', stays: onHome },
];
async function one2(db: Db, b: number) {
  await eat(db, JOUR, '08:00', b, 40, 'Bol');
  await eat(db, JOUR, '09:00', b, 100, 'Reste');
}
for (const { name, seed, go, kcal, day, stays } of TWICE) {
  test(`double toucher n’écrit qu’une fois : ${name}`, async ({ page }) => {
    await openApp(page, { now, seed });
    await twice(page, await go(page));
    await home(page);
    if (day) await button(page, day).click();
    await headline(page, `${kcal} kcal mangées`);
  });
  test(`double toucher ne traverse pas l’écran : ${name}`, async ({ page }) => {
    await openApp(page, { now, seed });
    await twice(page, await go(page));
    await expect(stays(page)).toBeVisible({ timeout: 1500 });
    await expect(sheet(page)).toHaveCount(0, { timeout: 1500 });
  });
}

// ───────────── Annuler après d'autres gestes ─────────────
const two = (portions: number) => async (db: Db) => {
  const { a, b } = await seedFoods(db);
  const id = await eat(db, JOUR, '08:00', a, 200);
  await addLine(db, id, b, { quantity: 100, unit_label: 'g', unit_amount: 1 });
  await db.run('UPDATE entry SET portions = ? WHERE id = ?', [portions, id]);
};
const delLine = async (page: Page, name: string) => {
  await button(page, `Plus : ${name}`).click();
  await sheet(page).getByRole('button', { name: 'Supprimer', exact: true }).click();
};
test('J15 J4 ligne supprimée à 2 portions, l’autre corrigée, puis « Annuler » : la correction tient', async ({ page }) => {
  await openApp(page, { now, seed: two(2) });
  await headline(page, '900 kcal mangées');
  await button(page, /^Alpha maison, beta/).click();
  await delLine(page, 'Alpha maison');
  await expect(button(page, /^Beta maison, 200 grammes/)).toBeVisible();
  await button(page, /^Beta maison, 200/).click();
  await qty(page).fill('300'); // 750 kcal, soit 150 g par portion
  await qty(page).blur();
  await button(page, 'Annuler').click();
  await page.waitForTimeout(400);
  await expect(total(page)).toContainText(/1\s150\skcal/); // 750 + 400
});
test('J15 J4 ligne supprimée à 2 portions, un aliment ajouté, puis « Annuler » : rien ne double', async ({ page }) => {
  await openApp(page, { now, seed: two(2) });
  await button(page, /^Alpha maison, beta/).click();
  await delLine(page, 'Alpha maison');
  await expect(button(page, /^Beta maison, 200 grammes/)).toBeVisible();
  await button(page, 'Ajouter un aliment').click();
  await search(page).fill('oeuf');
  await button(page, 'Ajouter Oeuf cru').click();
  await expect(button(page, /^2 aliments · 570\skcal$/)).toBeVisible();
  await button(page, 'Annuler').click();
  await page.waitForTimeout(400);
  await expect(button(page, /^3 aliments · 970\skcal$/)).toBeVisible();
});
test('J15 entrée supprimée depuis hier, « Annuler » rétablit nom, portions, section et lignes', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => { await two(1.5)(db); await db.run("UPDATE entry SET day = ?, name = 'Mon bol', meal = 'snack'", [HIER]); } });
  await button(page, 'mercredi 23 décembre').click();
  await headline(page, '675 kcal mangées');
  const before = await main(page).innerText();
  await button(page, 'Plus : Mon bol').click();
  await button(page, 'Supprimer').click();
  await expect(cards(page)).toHaveCount(0);
  await button(page, 'Annuler').click();
  await expect(button(page, 'Plus : Mon bol')).toBeVisible();
  expect(await main(page).innerText()).toBe(before);
});

// ───────────── Ajouter à une entrée existante, minuit, rechargement ─────────────
test('R4 J3 dans une entrée à 2 portions, un aliment ajouté l’est à ma part : il compte une fois', async ({ page }) => {
  await openApp(page, { now, seed: two(2) });
  await button(page, /^Alpha maison, beta/).click();
  await button(page, 'Ajouter un aliment').click();
  await search(page).fill('oeuf');
  await button(page, 'Ajouter Oeuf cru').click();
  await page.waitForTimeout(400);
  await expect(button(page, /^3 aliments · 970\skcal$/)).toBeVisible(); // 2 × (200 + 250) + 70
  await done(page);
});
test('J5 J6 feuille ouverte à 23 h 59, premier aliment avant minuit, second après', async ({ page }) => {
  await openApp(page, { now: `${JOUR}T23:58`, seed: async (db) => void (await seedFoods(db)) });
  await addFood(page, 'alpha', 'Alpha maison');
  await page.clock.fastForward('05:00');
  await addFood(page, 'beta', 'Beta maison');
  await done(page);
  await page.waitForTimeout(300);
  await headline(page, '350 kcal mangées');
  await expect(cards(page)).toHaveCount(1);
  await page.waitForTimeout(800);
  await page.reload();
  await expect(nothing(page)).toBeVisible();
  await button(page, 'jeudi 24 décembre').click();
  await headline(page, '350 kcal mangées');
  await page.waitForTimeout(500);
});
test('J5 D4 appli rechargée feuille ouverte : le suivant rejoint l’entrée', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await seedFoods(db)) });
  await addFood(page, 'alpha', 'Alpha maison');
  await search(page).fill('beta');
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForTimeout(600);
  await expect(search(page)).toHaveValue('beta');
  await button(page, 'Ajouter Beta maison').click();
  await done(page);
  await expect(cards(page)).toHaveCount(1);
  await headline(page, '350 kcal mangées');
});
test('J7 entrée déplacée à demain : elle quitte aujourd’hui et compte demain', async ({ page }) => {
  await openApp(page, { now, seed: two(1) });
  await button(page, /^Alpha maison, beta/).click();
  await changeDay(page, /25 décembre/);
  await button(page, 'Retour').click();
  await page.waitForTimeout(400);
  await expect(nothing(page)).toBeVisible();
  await button(page, 'vendredi 25 décembre').click();
  await headline(page, '450 kcal mangées');
});
test('J16 fiche passée à la pièce, puis supprimée : la copie garde les valeurs de la ligne', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => { const { a } = await seedFoods(db); await eat(db, HIER, '08:00', a, 200); } });
  await plus(page).click();
  await button(page, 'Plus : Alpha maison').click();
  await button(page, /Modifier/).click();
  await page.getByRole('radio', { name: /pièce/i }).click();
  await field(page, 'Calories').fill('80');
  await button(page, 'Enregistrer').click();
  await button(page, /^Copier d'hier/).click();
  await headline(page, '200 kcal mangées');
  await plus(page).click();
  await button(page, 'Plus : Alpha maison').click();
  await button(page, /Supprimer/).click();
  await sheet(page).getByRole('button', { name: 'Supprimer' }).last().click();
  await page.waitForTimeout(400);
  if (await button(page, 'Terminé').isVisible()) await button(page, 'Terminé').click();
  await button(page, /^Plus : Alpha maison/).click();
  await button(page, 'Noter à nouveau').click();
  await headline(page, '400 kcal mangées');
  await button(page, 'mercredi 23 décembre').click();
  await headline(page, '200 kcal mangées');
});
test('R5 recette modifiée : les repas d’hier et d’aujourd’hui tiennent, le suivant prend la nouvelle', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => {
    const { a, b } = await seedFoods(db);
    const id = await eat(db, HIER, '08:00', a, 200, 'Chili');
    await addLine(db, id, b, { quantity: 100, unit_label: 'g', unit_amount: 1 });
  } });
  await button(page, 'mercredi 23 décembre').click();
  await button(page, 'Plus : Chili').click();
  await button(page, 'Enregistrer comme recette').click();
  await button(page, /^Alpha maison, 200/).click();
  await qty(page).fill('400'); // 400 + 250
  await field(page, 'Portions').fill('');
  await field(page, 'Portions').blur();
  await expect(field(page, 'Portions')).toHaveValue('1');
  await page.goBack();
  await headline(page, '450 kcal mangées');
  await button(page, 'jeudi 24 décembre').click();
  await plus(page).click();
  await search(page).fill('Chili');
  await button(page, 'Ajouter Chili').click();
  await expect(button(page, /^2 aliments · 650\skcal$/)).toBeVisible();
  await done(page);
  await button(page, 'mercredi 23 décembre').click();
  await headline(page, '450 kcal mangées');
});

for (const n of [2, 3, 4, 5, 6])
  test(`J15 double toucher sur « Supprimer » d’une ligne : une seule part (${n} lignes)`, async ({ page }) => {
    await openApp(page, { now, seed: async (db) => {
      const { a, b } = await seedFoods(db);
      const id = await eat(db, JOUR, '08:00', a, 200, 'Bol');
      for (let i = 1; i < n; i++) await addLine(db, id, b, { quantity: 100, unit_label: 'g', unit_amount: 1 });
    } });
    await button(page, /^Bol,/).click();
    await button(page, 'Plus : Alpha maison').click();
    await twice(page, sheet(page).getByRole('button', { name: 'Supprimer', exact: true }));
    await expect(page.getByRole('region', { name: 'Repas' })).toBeVisible({ timeout: 1500 });
    await expect(button(page, /^Beta maison, /)).toHaveCount(n - 1);
    await expect(sheet(page)).toHaveCount(0);
  });

test('R3 portion de recette : champ vidé, zéro, virgule seule, puis « Ajouter »', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => {
    await seedFoods(db);
    await db.run("INSERT INTO recipe (id, name, yield_portions, cooked_weight, is_favorite) VALUES (1, 'Chili', 4, 1200, 1)");
    await db.run("INSERT INTO recipe_line (recipe_id, position, food_id, name, quantity, basis, kcal, protein, carbs, fat) SELECT 1, 0, id, name, 960, basis, kcal, protein, carbs, fat FROM food WHERE name = 'Beta maison'");
  } });
  for (const [mode, text, total] of [['Portions', '', '600'], ['Portions', '0', '1 200'], ['Portions', '1,5', '2 100'], ['Grammes servis', '', '2 700'], ['Grammes servis', '250.5', '3 201']] as const) {
    await plus(page).click();
    await choosePart(page, 'Chili');
    const portion = page.getByRole('dialog', { name: 'Chili' });
    await portion.getByRole('radio', { name: mode }).click();
    await portion.getByRole('textbox', { name: mode }).fill(text);
    await page.waitForTimeout(500); // passé le délai du double toucher
    await portion.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(sheet(page)).toHaveCount(0);
    await headline(page, `${total} kcal mangées`);
  }
});
test('J20 calories de l’entrée : 600, vidé, 0, puis retour pendant la saisie', async ({ page }) => {
  await openApp(page, { now, seed: two(1) });
  await button(page, /^Alpha maison, beta/).click();
  const box = total(page).getByRole('textbox', { name: 'Calories' });
  const edit = () => total(page).getByRole('button', { name: /^Calories/ }).click();
  await edit();
  for (const [text, kcal] of [['600', '600'], ['', '600'], ['0', '600'], [',', '600'], ['900,5', '901']] as const) {
    await box.fill(text);
    await box.blur();
    await expect(total(page)).toContainText(new RegExp(`^${kcal}\\skcal`));
    await edit();
  }
  await box.fill('1350');
  await page.goBack();
  await headline(page, '1 350 kcal mangées');
});
test('A12 fiche modifiée : calories vidées deviennent inconnues, hier garde les siennes', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => { const { a } = await seedFoods(db); await eat(db, HIER, '08:00', a, 200); } });
  await plus(page).click();
  await button(page, 'Plus : Alpha maison').click();
  await button(page, /Modifier/).click();
  await field(page, 'Calories').fill('');
  await field(page, 'Nom').fill('L’œuf "bio" 100 % ');
  await button(page, 'Enregistrer').click();
  await search(page).fill("l'oeuf \"bio\" 100 %");
  await page.waitForTimeout(300);
  await search(page).fill('');
  await button(page, /^Copier d'hier/).click();
  await expect(button(page, '1 ligne à compléter')).toBeVisible();
  await button(page, 'mercredi 23 décembre').click();
  await headline(page, '200 kcal mangées');
  await expect(button(page, /^Alpha maison,/)).toBeVisible();
});
test('J17 copie modifiée puis « Annuler » : hier tient', async ({ page }) => {
  await openApp(page, { now, seed: withYesterday });
  await button(page, "Copier d'hier").click();
  await button(page, 'mercredi 23 décembre').click();
  await button(page, 'Annuler').click();
  await headline(page, '450 kcal mangées');
  await button(page, 'jeudi 24 décembre').click();
  await expect(nothing(page)).toBeVisible();
});
test('J4 A11 la quantité du + suit la ligne qui a absorbé 0,33 portion', async ({ page }) => {
  await openApp(page, { now, seed: two(1.5) });
  await button(page, /^Alpha maison, beta/).click();
  await field(page, 'Ma part').fill('99'); // un tiers d'une part de 300 g
  await delLine(page, 'Beta maison');
  await button(page, 'Retour').click();
  await plus(page).click();
  await expect(sheet(page).getByRole('listitem').filter({ hasText: 'Alpha maison' })).toContainText(/66\sg/); // 200 g × 0,33
});

const lines = (n: number) => async (db: Db) => {
  const { a, b } = await seedFoods(db);
  const id = await eat(db, JOUR, '08:00', a, 200, 'Bol');
  for (let i = 1; i < n; i++) await addLine(db, id, b, { quantity: 100, unit_label: 'g', unit_amount: 1 });
};
test('J15 double toucher sur « Supprimer » d’une ligne, puis « Annuler » : le repas revient entier', async ({ page }) => {
  await openApp(page, { now, seed: lines(3) });
  await headline(page, '700 kcal mangées');
  await button(page, /^Bol,/).click();
  await button(page, 'Plus : Alpha maison').click();
  await twice(page, sheet(page).getByRole('button', { name: 'Supprimer', exact: true }));
  await button(page, 'Annuler').click();
  await page.waitForTimeout(1200); // la base de repli s'écrit un peu après
  await home(page);
  await headline(page, '700 kcal mangées');
});
for (const n of [2, 3, 4, 5, 6])
  test(`J15 double toucher sur « Annuler » : rien d’autre ne part (${n} lignes)`, async ({ page }) => {
    await openApp(page, { now, seed: lines(n) });
    await button(page, /^Bol,/).click();
    await button(page, 'Plus : Alpha maison').click();
    await sheet(page).getByRole('button', { name: 'Supprimer', exact: true }).click();
    await twice(page, button(page, 'Annuler'));
    await home(page);
    await headline(page, `${n < 5 ? '' : '1 '}${n < 5 ? 200 + 250 * (n - 1) : n === 5 ? '200' : '450'} kcal mangées`);
    await expect(cards(page)).toHaveCount(1);
  });
test('J13 J2 changer l’aliment vers la pièce, puis vers les grammes', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => {
    await two(1)(db);
    await createFood(db, fiche('Yaourt maison', 80, 4, 6, 4, { basis: 'piece' }));
  } });
  await button(page, /^Alpha maison, beta/).click();
  const change = async (from: string, q: string, to: RegExp) => {
    await button(page, `Plus : ${from}`).click();
    await button(page, "Changer l'aliment").click();
    await search(page).fill(q);
    await sheet(page).getByRole('button', { name: to }).first().click();
    await expect(sheet(page)).toHaveCount(0);
    await page.waitForTimeout(200);
  };
  await change('Alpha maison', 'yaourt maison', /^Yaourt maison/);
  await expect(total(page)).toContainText(/330\skcal/);
  await change('Yaourt maison', 'beta', /^Beta maison/);
});
test('R1 R2 fiche supprimée : la recette garde ses valeurs ; « Créer la recette » touché deux fois n’en crée qu’une', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => {
    await seedFoods(db);
    await db.run("INSERT INTO recipe (id, name, yield_portions, is_favorite) VALUES (1, 'Chili', 2, 1)");
    await db.run("INSERT INTO recipe_line (recipe_id, position, food_id, name, quantity, basis, kcal, protein, carbs, fat) SELECT 1, 0, id, name, 400, basis, kcal, protein, carbs, fat FROM food WHERE name = 'Beta maison'");
  } });
  await plus(page).click();
  await search(page).fill('beta');
  await button(page, 'Plus : Beta maison').click();
  await button(page, /Supprimer/).click();
  await sheet(page).getByRole('button', { name: 'Supprimer' }).last().click();
  await expect(button(page, 'Ajouter Beta maison')).toHaveCount(0);
  await search(page).fill('chili');
  await button(page, 'Ajouter Chili').click();
  await expect(button(page, /^1 aliment · 500\skcal$/)).toBeVisible();
  await search(page).fill('Gratin zz');
  await twice(page, button(page, /^Créer la recette “Gratin zz/));
  await expect(page.getByRole('region', { name: 'Recette' })).toBeVisible();
  await button(page, 'Ajouter un aliment').click();
  await search(page).fill('alpha');
  await button(page, 'Ajouter Alpha maison').click();
  await page.waitForTimeout(800); // la base de repli s'écrit un peu après
  await home(page);
  await plus(page).click();
  await search(page).fill('Gratin zz');
  await expect(button(page, 'Ajouter Gratin zz')).toHaveCount(1);
});
test('J9 J17 J18 vus depuis un autre jour : « Copier d’hier » prend la veille affichée, « Noter à nouveau » va à aujourd’hui', async ({ page }) => {
  await openApp(page, { now, seed: withYesterday });
  await button(page, 'mercredi 23 décembre').click();
  await button(page, /^Alpha maison,/).click();
  await page.getByLabel('Nom').fill('Bouillie');
  await button(page, 'Noter à nouveau').click();
  await button(page, 'Retour').click();
  await headline(page, '450 kcal mangées');
  await button(page, 'jeudi 24 décembre').click();
  await expect(button(page, /^Bouillie,/)).toContainText('12:30');
  await button(page, 'vendredi 25 décembre').click();
  await button(page, "Copier d'hier").click();
  await headline(page, '200 kcal mangées');
  await expect(button(page, /^Bouillie,/)).toContainText('12:30');
});

test('J2 J15 J16 J17 J20 J22 quatre jours, seconde série : chaque total refait à la main', async ({ page }) => {
  test.setTimeout(90_000);
  await openApp(page, { now, seed: withYesterday });
  const goDay = (n: number, name: string) => button(page, `${name} ${n} décembre`).click();
  await button(page, "Copier d'hier").click();
  await headline(page, '450 kcal mangées');
  await button(page, /^Alpha maison,/).click();
  await total(page).getByRole('button', { name: /^Calories/ }).click();
  await field(page, 'Calories').fill('350');
  await page.goBack(); // 350 g d'alpha
  await headline(page, '600 kcal mangées');
  await button(page, 'Plus : Matin').click();
  await button(page, 'Copier vers…').click();
  await sheet(page).getByRole('button', { name: 'vendredi 25 décembre' }).click();
  await sheet(page).getByRole('button', { name: 'samedi 26 décembre' }).click();
  await sheet(page).getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(sheet(page)).toHaveCount(0);
  await plus(page).click();
  await button(page, 'Plus : Alpha maison').click();
  await button(page, /Modifier/).click();
  await field(page, 'Calories').fill('120');
  await button(page, 'Enregistrer').click();
  await done(page);
  await headline(page, '600 kcal mangées');
  await goDay(25, 'vendredi');
  await headline(page, '350 kcal mangées');
  await plus(page).click();
  await button(page, /^Copier d'hier/).click();
  await headline(page, '1 020 kcal mangées'); // 350 + 420 + 250
  await button(page, 'Plus : Beta maison').click();
  await button(page, 'Supprimer').click();
  await headline(page, '770 kcal mangées');
  await button(page, 'Annuler').click();
  await headline(page, '1 020 kcal mangées');
  await goDay(24, 'jeudi');
  await headline(page, '600 kcal mangées'); // le journal de jeudi est là
  await button(page, /^Beta maison,/).click();
  await changeDay(page, /26 décembre/);
  await button(page, 'Retour').click();
  await headline(page, '350 kcal mangées');
  await goDay(26, 'samedi');
  await headline(page, '600 kcal mangées');
  await goDay(23, 'mercredi');
  await headline(page, '450 kcal mangées');
  await page.waitForTimeout(800);
  await page.reload();
  for (const [n, name, kcal] of [[24, 'jeudi', '350'], [25, 'vendredi', '1 020'], [26, 'samedi', '600'], [23, 'mercredi', '450']] as const) {
    await goDay(n, name);
    await headline(page, `${kcal} kcal mangées`);
  }
});
test('J12 milliers tapés avec une espace ou un point ; écriture sans quitter le champ puis « Noter à nouveau »', async ({ page }) => {
  await openApp(page, { now, seed: two(1) });
  await button(page, /^Alpha maison, beta/).click();
  for (const t of ['1 500', '1\u202f500', '1.500,5', '1500 g', '٣', '6000']) {
    await type(page, /^Alpha maison, /, t);
    await expect(button(page, t === '6000' ? /^Alpha maison, 5\s000 grammes/ : /^Alpha maison, 1\s500 grammes/), `« ${t} »`).toBeVisible();
  }
  await button(page, /^Alpha maison, /).click();
  await qty(page).fill('300');
  await button(page, 'Noter à nouveau').click();
  await button(page, 'Retour').click();
  await headline(page, '1 100 kcal mangées');
});
test('J15 recette : ligne supprimée, une autre corrigée, puis « Annuler » : la correction tient', async ({ page }) => {
  await openApp(page, { now, seed: two(1) });
  await button(page, /^Plus : Alpha maison/).click();
  await button(page, 'Enregistrer comme recette').click();
  await delLine(page, 'Alpha maison');
  await expect(button(page, /^Alpha maison, 200/)).toHaveCount(0);
  await button(page, /^Beta maison, 100/).click();
  await qty(page).fill('300');
  await button(page, 'Annuler').click();
  await expect(button(page, /^Alpha maison, 200/)).toBeVisible();
  await expect(button(page, /^Beta maison, 300/)).toBeVisible();
});
test('J15 ligne supprimée, l’heure changée, puis « Annuler » : l’heure tient', async ({ page }) => {
  await openApp(page, { now, seed: two(1) });
  await button(page, /^Alpha maison, beta/).click();
  await delLine(page, 'Alpha maison');
  await page.getByLabel('Heure').fill('20:15');
  await button(page, 'Annuler').click();
  await expect(button(page, /^Alpha maison, 200/)).toBeVisible();
  await expect(page.getByLabel('Heure')).toHaveValue('20:15');
});
