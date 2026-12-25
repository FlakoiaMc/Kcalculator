import { expect, test, type Locator, type Page } from '@playwright/test';
import { openApp, plus } from './app.ts';
import { audit } from './ecran.ts';

/**
 * Le kit d'écran, essayé sur sa galerie (src/ui/gallery), servie par Vite en développement et jamais publiée.
 * Les gestes passent par le protocole de Chrome : de vrais touchers, que le navigateur peut prendre pour défiler.
 */
const open = async (page: Page, query = '') => {
  await page.goto(`./${query}`);
  await expect(page.getByRole('button', { name: "Aujourd'hui" })).toBeVisible();
  // React affiche d'abord, puis s'abonne à la navigation : quelques millisecondes qu'un doigt ne voit pas, mais qu'un essai trouve.
  await page.evaluate(() => new Promise((ready) => requestAnimationFrame(() => setTimeout(ready))));
};
const sheet = (page: Page, name = 'Ajouter') => page.getByRole('dialog', { name });

interface Spot {
  x: number;
  y: number;
}
const centre = async (target: Locator): Promise<Spot> => {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  return (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Spot[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
}

/** Pose le doigt, le déplace en `ms`, puis le lève. `hold` : il s'arrête d'abord, et la liste ne file pas sur sa lancée. */
async function drag(page: Page, from: Spot, by: Partial<Spot>, { ms = 200, hold = 0 } = {}) {
  const send = await finger(page);
  const steps = Math.max(3, Math.round(ms / 16));
  await send('touchStart', [from]);
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(ms / steps);
    await send('touchMove', [{ x: from.x + ((by.x ?? 0) * i) / steps, y: from.y + ((by.y ?? 0) * i) / steps }]);
  }
  await page.waitForTimeout(hold);
  await send('touchEnd', []);
}

/** Appui long : le doigt ne bouge pas. */
const press = (page: Page, at: Spot) => drag(page, at, {}, { ms: 600 });

/** Note chaque fois que l'élément bouge sous le doigt. À lire une fois le geste fini. */
async function watchMoves(target: Locator) {
  const seen = await target.evaluateHandle((el) => {
    const styles: (string | null)[] = [];
    new MutationObserver(() => styles.push(el.getAttribute('style'))).observe(el, { attributeFilter: ['style'] });
    return styles;
  });
  return () => seen.jsonValue();
}

test.describe('feuille', () => {
  test('le clavier s’ouvre dans le geste : le champ a le focus avant la fin du toucher', async ({ page }) => {
    await open(page);
    const focused = await page.getByRole('button', { name: 'Ajouter', exact: true }).evaluate((button) => {
      (button as HTMLButtonElement).click();
      return document.activeElement?.getAttribute('aria-label');
    });
    expect(focused).toBe('Chercher un aliment');
  });

  test('garde le focus dedans, le rend au bouton ; Échap la ferme', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(sheet(page)).toBeVisible();
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !document.activeElement?.closest('[data-base]'))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ajouter', exact: true })).toBeFocused();
  });

  test('ce qu’elle couvre ne répond plus, ni au doigt ni à la voix', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(page.getByRole('button', { name: "Aujourd'hui" })).toHaveCount(0);
  });

  test('toucher le fond la ferme', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: "Aujourd'hui" }).click();
    await expect(sheet(page, 'Choisir un jour')).toBeVisible();
    await page.touchscreen.tap(195, 40);
    await expect(sheet(page, 'Choisir un jour')).toHaveCount(0);
  });

  test('glisser sa poignée vers le bas la ferme, un petit écart la laisse en place', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await page.waitForTimeout(350);
    const top = (await sheet(page).boundingBox())!;
    const handle = { x: 195, y: top.y + 10 };
    await drag(page, handle, { y: 60 }, { ms: 400 });
    await expect.poll(async () => (await sheet(page).boundingBox())!.y).toBeCloseTo(top.y, 0);
    await drag(page, handle, { y: 420 });
    await expect(sheet(page)).toHaveCount(0);
  });

  test('en haut de sa liste, tirer vers le bas la descend ; plus bas, la liste défile', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await page.waitForTimeout(350);
    const list = page.locator('[role=dialog] [data-scroll]');
    await drag(page, { x: 195, y: 600 }, { y: -300 }, { hold: 150 });
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
    const moves = await watchMoves(sheet(page));
    await drag(page, { x: 195, y: 400 }, { y: 60 }, { hold: 150 });
    expect(await moves(), 'la liste défile, la feuille ne bouge pas').toEqual([]);
    await list.evaluate((el) => (el.scrollTop = 0));
    await drag(page, { x: 195, y: 300 }, { y: 400 });
    await expect(sheet(page)).toHaveCount(0);
  });

  test('confirmation : « Annuler » ne fait rien ; l’action ferme la feuille, puis agit', async ({ page }) => {
    await page.goto('./?tab=analysis');
    const ask = page.getByRole('button', { name: 'Confirmer' });
    const question = sheet(page, 'Supprimer « Pain maison » ?');
    await ask.click();
    await expect(question).toContainText('Les repas déjà notés gardent leurs valeurs.');
    await question.getByRole('button', { name: 'Annuler' }).click();
    await expect(question).toHaveCount(0);
    await expect(page.getByRole('status')).toBeEmpty();
    await ask.click();
    await question.getByRole('button', { name: 'Supprimer' }).click();
    await expect(question).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText('Supprimé');
  });

  test('le geste retour la ferme ; deux retours rapides ferment aussi l’écran du dessous', async ({ page }) => {
    await open(page);
    const address = page.url();
    await page.getByRole('button', { name: '1 961 − 633' }).click();
    await expect(page.getByRole('heading', { name: 'Cibles' })).toBeVisible();
    await page.getByRole('button', { name: 'Ouvrir la feuille' }).click();
    await expect(sheet(page)).toBeVisible();
    expect(page.url(), 'l’adresse ne change jamais').toBe(address);
    await page.goBack();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Cibles' })).toBeVisible();

    await page.getByRole('button', { name: 'Ouvrir la feuille' }).click();
    await expect(sheet(page)).toBeVisible();
    await page.evaluate(() => {
      history.back();
      setTimeout(() => history.back(), 30);
    });
    await expect(page.getByRole('heading', { name: 'Cibles' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: "Aujourd'hui" })).toBeVisible();
    expect(page.url()).toBe(address);
  });

  test('sa barre du bas et l’annonce restent au-dessus du clavier', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await page.waitForTimeout(350);
    const done = page.getByRole('button', { name: 'Terminé' });
    const before = (await done.boundingBox())!.y;
    await fakeKeyboard(page, { height: 844 - 336 });
    await expect.poll(async () => (await done.boundingBox())!.y).toBeCloseTo(before - 336, 0);
    await fakeKeyboard(page, { height: 844 });
    await expect.poll(async () => (await done.boundingBox())!.y).toBeCloseTo(before, 0);
  });
});

test.describe('clavier', () => {
  test('le champ touché reste visible au-dessus de la barre du bas', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await page.getByRole('searchbox').fill('quinoua');
    await page.getByRole('button', { name: 'Créer “quinoua”' }).click();
    const field = page.getByRole('textbox', { name: 'Lipides' });
    await field.tap();
    await page.waitForTimeout(350);
    await fakeKeyboard(page, { height: 844 - 336 });
    const bar = (await page.getByRole('button', { name: 'Créer', exact: true }).boundingBox())!;
    const box = (await field.boundingBox())!;
    expect(bar.y + bar.height, 'la barre du bas, au-dessus du clavier').toBeLessThanOrEqual(844 - 336);
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
  });

  test('quand iOS décale la page pour montrer le champ, le champ ne bouge pas une seconde fois', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: /^Oeuf cru, riz/ }).click();
    await page.getByRole('button', { name: /^Riz blanc/ }).click();
    await page.waitForTimeout(350);
    const field = page.getByRole('textbox', { name: 'Quantité' });
    await field.tap();
    const before = (await field.boundingBox())!.y;
    await fakeKeyboard(page, { height: 844 - 336, offsetTop: 250 });
    expect((await field.boundingBox())!.y).toBeCloseTo(before, 0);
  });

  test('fermé, il laisse la page à sa place', async ({ page }) => {
    await open(page);
    // iOS décale la page pour montrer le champ, et l'oublie parfois ainsi.
    await page.evaluate(() => {
      document.documentElement.style.height = '2000px';
      window.scrollTo(0, 40);
    });
    await page.waitForTimeout(150); // WebKit défile sur un autre fil : la page doit être posée, comme derrière un vrai clavier
    await fakeKeyboard(page, { height: 844 - 336, offsetTop: 40 });
    await fakeKeyboard(page, { height: 844 });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0); // WebKit défile un instant après la demande
  });
});

test.describe('panne', () => {
  test('un écran qui plante se retire : une fois l’erreur lue, l’écran du dessous répond', async ({ page }) => {
    await page.goto('./?tab=analysis');
    await page.getByRole('button', { name: 'Écran qui plante' }).click();
    const panel = page.getByRole('alertdialog');
    await expect(panel).toContainText('panne inventée');
    await panel.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Annonce', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('3 entrées copiées');
  });

  test('un onglet qui plante laisse les autres en service et se relance', async ({ page }) => {
    await page.goto('./?tab=analysis');
    await page.getByRole('button', { name: 'Onglet qui plante' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Accueil' }).click();
    await expect(page.getByRole('button', { name: "Aujourd'hui" })).toBeVisible();
    await page.getByRole('button', { name: 'Kit', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Boutons' }), 'revenir le relance').toBeVisible();

    await page.getByRole('button', { name: 'Onglet qui plante' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Réessayer' }).click();
    await expect(page.getByRole('heading', { name: 'Boutons' })).toBeVisible();
  });
});

test.describe('saisie interrompue', () => {
  const add = (page: Page) => page.getByRole('button', { name: 'Ajouter', exact: true });
  const search = (page: Page) => page.getByRole('searchbox');
  /** iOS peut couper l'appli à tout instant, même au milieu d'une animation. */
  const freeze = (page: Page) => page.evaluate(() => document.getAnimations().forEach((animation) => animation.pause()));

  test('D4 la feuille revient avec son texte ; quittée exprès, elle ne revient pas, même coupée avant la fin de sa sortie', async ({ page }) => {
    await open(page);
    await add(page).click();
    await search(page).fill('riz');
    await page.reload();
    await expect(search(page)).toHaveValue('riz');
    await page.getByRole('button', { name: 'Terminé' }).click();
    await freeze(page);
    await page.reload();
    await expect(page.getByRole('button', { name: "Aujourd'hui" })).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
  });

  test('D4 rouverte pendant que l’ancienne finit de sortir, la feuille est vide, puis garde ce qu’on y tape', async ({ page }) => {
    await open(page);
    await add(page).click();
    await search(page).fill('riz');
    await page.getByRole('button', { name: 'Terminé' }).click();
    await add(page).click();
    await expect(search(page)).toHaveValue('');
    await search(page).fill('tomate');
    await expect(page.locator('[role=dialog]'), 'l’ancienne est partie').toHaveCount(1);
    await page.reload();
    await expect(search(page)).toHaveValue('tomate');
  });

  test('D4 un champ quitté par la fermeture de son écran ne fait pas revenir la saisie', async ({ page }) => {
    await open(page);
    await add(page).click();
    await search(page).fill('quinoua');
    const create = page.getByRole('button', { name: 'Créer “quinoua”' });
    const name = page.getByRole('textbox', { name: 'Nom', exact: true });
    await create.click();
    await name.fill('Pain '); // l'espace du clavier d'iOS : retirée en quittant le champ, donc après la fermeture
    await page.keyboard.press('Escape');
    await freeze(page);
    await create.click();
    await expect(name).toHaveValue('quinoua');
  });

  test('D4 un brouillon qui fait planter son écran est oublié : l’appli ne plante qu’une fois', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const layers = [{ id: 1, kind: 'screen', screen: { name: 'entry', entryId: 0 } }];
      sessionStorage.setItem('draft.essai', JSON.stringify({ layers, day: '2026-12-24', leftOn: '2026-12-24' }));
    });
    await page.reload();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Fermer' }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: "Aujourd'hui" })).toBeVisible();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  });

  test.describe('dans la vraie appli', () => {
    test.use({ baseURL: ({ baseURL }, use) => use(new URL('/Kcalculator/', baseURL).href) });

    test('D4 la recherche revient à chaque relance ; terminée, elle ne revient plus', async ({ page }) => {
      const field = page.getByLabel('Chercher un aliment');
      await openApp(page, { seed: async () => {} });
      await plus(page).click();
      await field.fill('quinoua');
      for (const time of ['première', 'seconde']) {
        await page.waitForTimeout(500); // le temps de l'écrire
        await page.reload();
        await expect(field, `${time} relance`).toHaveValue('quinoua');
      }
      await page.getByRole('button', { name: 'Terminé' }).click();
      await page.waitForTimeout(1_500); // le temps de l'effacer : en repli, chaque écriture recopie la base entière
      await page.reload();
      await expect(page.getByRole('button', { name: "Aujourd'hui" })).toBeVisible();
      await expect(field).toHaveCount(0);
    });
  });
});

test.describe('rangée', () => {
  const EGG = 'Oeuf cru, riz blanc, tomate sans précision';
  const entry = (page: Page) => page.getByRole('region', { name: 'Entrée' });
  const openEntry = async (page: Page) => {
    await open(page);
    await page.getByRole('button', { name: /^Oeuf cru, riz/ }).click();
    await expect(entry(page)).toBeVisible();
    await page.waitForTimeout(350);
  };
  const line = (page: Page, name: string) => entry(page).getByRole('listitem').filter({ hasText: name });

  test('appui long : le menu s’ouvre, et lever le doigt n’ouvre pas la carte', async ({ page }) => {
    await open(page);
    await press(page, await centre(page.getByRole('button', { name: /^Oeuf cru, riz/ })));
    await expect(sheet(page, EGG)).toBeVisible();
    await page.waitForTimeout(350);
    await expect(entry(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Noter à nouveau' }).tap();
    await expect(page.getByRole('status'), 'le toucher suivant compte').toContainText('noté à nouveau');
  });

  test('appui long en haut de l’écran : lever le doigt au-dessus du fond ne referme pas le menu', async ({ page }) => {
    await open(page);
    await page.locator('[data-scroll]').evaluate((el) => el.scrollTo(0, 5000));
    const card = page.getByRole('button', { name: /^Yaourt/ });
    const finger = await centre(card);
    await press(page, finger);
    await page.waitForTimeout(350);
    const menu = sheet(page, 'Yaourt nature, flocon d’avoine, banane');
    expect((await menu.boundingBox())!.y, 'le doigt est au-dessus du fond').toBeGreaterThan(finger.y);
    await page.touchscreen.tap(finger.x, finger.y);
    await expect(menu, 'le toucher suivant, lui, le referme').toHaveCount(0);
  });

  test('appui long : lever le doigt à l’instant où le menu s’ouvre ne touche ni le menu ni le fond', async ({ page }) => {
    await page.clock.install();
    await open(page);
    const send = await finger(page);
    for (const card of [/^Yaourt/, /^Oeuf cru, riz/]) {
      await send('touchStart', [await centre(page.getByRole('button', { name: card }))]);
      await page.clock.runFor(450); // le navigateur, lui, croit à un toucher bref : il envoie un clic
      await expect(page.getByRole('dialog')).toBeVisible();
      await send('touchEnd', []);
      await page.waitForTimeout(400);
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await expect(page.getByRole('status')).toBeEmpty();
  });

  test('un toucher ouvre la carte ; défiler n’ouvre rien', async ({ page }) => {
    await open(page);
    const card = page.getByRole('button', { name: /^Oeuf cru, riz/ });
    await drag(page, await centre(card), { y: -200 }, { ms: 700 });
    await expect(sheet(page, EGG)).toHaveCount(0);
    await expect(entry(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    await card.tap();
    await expect(entry(page)).toBeVisible();
  });

  test('un petit balayage découvre « Supprimer », qui agit ; « Annuler » remet la ligne', async ({ page }) => {
    await openEntry(page);
    const rice = line(page, 'Riz blanc');
    await expect(rice.getByRole('button', { name: 'Supprimer' })).toHaveCount(0);
    await drag(page, await centre(rice), { x: -80 }, { ms: 700, hold: 120 });
    await expect(page.getByRole('dialog'), 'même lent, ce n’est pas un appui long').toHaveCount(0);
    await rice.getByRole('button', { name: 'Supprimer' }).tap();
    await expect(rice).toHaveCount(0);
    await page.getByRole('button', { name: 'Annuler' }).tap();
    await expect(rice).toBeVisible();
  });

  test('un grand balayage supprime d’un seul geste', async ({ page }) => {
    await openEntry(page);
    await drag(page, await centre(line(page, 'Riz blanc')), { x: -220 });
    await expect(line(page, 'Riz blanc')).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText('Riz blanc, cuit, sans sel ajouté supprimé');
  });

  test('une seule rangée ouverte à la fois ; balayer vers la droite la referme', async ({ page }) => {
    await openEntry(page);
    const remove = (name: string) => line(page, name).getByRole('button', { name: 'Supprimer' });
    await drag(page, await centre(line(page, 'Riz blanc')), { x: -80 }, { hold: 120 });
    await expect(remove('Riz blanc')).toBeVisible();
    await drag(page, await centre(line(page, 'Tomate')), { x: -80 }, { hold: 120 });
    await expect(remove('Tomate')).toBeVisible();
    await expect(remove('Riz blanc')).toHaveCount(0);
    await drag(page, await centre(line(page, 'Tomate')), { x: 80 });
    await expect(remove('Tomate')).toHaveCount(0);
  });

  test('à la souris aussi, balayer une rangée ne la touche pas', async ({ page }) => {
    await openEntry(page);
    const from = await centre(line(page, 'Riz blanc'));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 80, from.y, { steps: 8 });
    await page.waitForTimeout(120);
    await page.mouse.up();
    await expect(line(page, 'Riz blanc').getByRole('button', { name: 'Supprimer' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Quantité' }), 'la ligne ne s’est pas ouverte').toHaveCount(0);
  });

  test('un doigt qui part vers le haut fait défiler, sans rien balayer', async ({ page }) => {
    await openEntry(page);
    const moves = await watchMoves(line(page, 'Riz blanc').locator('> div'));
    await drag(page, await centre(line(page, 'Riz blanc')), { x: -30, y: -200 }, { hold: 120 });
    await expect.poll(() => entry(page).locator('[data-scroll]').evaluate((el) => el.scrollTop)).toBeGreaterThan(80);
    expect(await moves()).toEqual([]);
  });

  test('⋯ offre les mêmes actions, « Supprimer » compris', async ({ page }) => {
    await openEntry(page);
    await page.getByRole('button', { name: 'Plus : Tomate, sans précision (aliment moyen)' }).tap();
    const menu = sheet(page, 'Tomate, sans précision (aliment moyen)');
    await expect(menu.getByRole('button', { name: "Changer l'aliment" })).toBeVisible();
    await menu.getByRole('button', { name: 'Supprimer' }).tap();
    await expect(line(page, 'Tomate')).toHaveCount(0);
  });
});

test.describe('champs', () => {
  const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });

  test('nombre : « , » ou « . », écrit à la française une fois quitté', async ({ page }) => {
    await page.goto('./?tab=analysis');
    const weight = field(page, 'Poids');
    await expect(weight).toHaveAttribute('inputmode', 'decimal');
    for (const text of ['81,4', '81.4', ' 81,40 ']) {
      await weight.fill(text);
      await weight.press('Enter');
      await expect(weight, 'Entrée ferme le clavier').not.toBeFocused();
      await expect(weight).toHaveValue('81,4');
    }
  });

  test('nombre : le toucher sélectionne tout, la frappe remplace', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: '1 961 − 633' }).click();
    const kcal = field(page, 'Calories');
    await kcal.tap();
    await page.waitForTimeout(100); // Safari pose son curseur après coup
    expect(await kcal.evaluate((el: HTMLInputElement) => el.value.slice(el.selectionStart!, el.selectionEnd!))).toMatch(/^1\s961$/);
    await page.keyboard.type('2100');
    await kcal.blur();
    await expect(kcal).toHaveValue(/^2\s100$/);
  });

  test('J14 nombre : un chiffre tapé aussitôt après le toucher n’est pas repris par la sélection', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-24T12:40') });
    await page.goto('./?tab=analysis');
    await page.clock.pauseAt(new Date('2026-12-24T12:41'));
    const weight = field(page, 'Poids');
    await weight.tap();
    await page.keyboard.type('7'); // sur un téléphone lent, avant que la sélection d'après le toucher ait eu son tour
    await page.clock.runFor(50);
    await page.keyboard.type('5');
    await expect(weight).toHaveValue('75');
  });

  test('nombre : vidé, il rend la dernière valeur valable ; hors bornes, la plus proche', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: '1 961 − 633' }).click();
    const kcal = field(page, 'Calories');
    for (const text of ['', 'abc', '0']) {
      await kcal.fill(text);
      await kcal.blur();
      await expect(kcal).toHaveValue(/^1\s961$/);
    }
    await kcal.fill('99999');
    await kcal.blur();
    await expect(kcal).toHaveValue(/^10\s000$/); // C3
  });

  test('emportés par le geste retour sans perdre le focus, les champs se rangent quand même', async ({ page }) => {
    await open(page);
    const card = page.getByRole('button', { name: /^Oeuf cru, riz/ });
    const rice = page.getByRole('button', { name: /^Riz blanc/ });
    await card.click();
    await rice.click();
    await field(page, 'Quantité').fill('1');
    await field(page, 'Quantité').fill('');
    await page.goBack();
    await card.click();
    await rice.click();
    await expect(field(page, 'Quantité'), 'vidé : la valeur d’avant').toHaveValue('150');
    await field(page, 'Nom').fill('Salade ');
    await page.goBack();
    await card.click();
    await expect(field(page, 'Nom')).toHaveValue('Salade');
  });

  test('nombre facultatif : vidé, il redevient inconnu et montre « ? »', async ({ page }) => {
    await page.goto('./?tab=analysis');
    const weight = field(page, 'Poids');
    await weight.fill('81');
    await weight.blur();
    await weight.fill('');
    await weight.blur();
    await expect(weight).toHaveValue('');
    await expect(weight).toHaveAttribute('placeholder', '?');
  });

  test('compteur : des touchers rapides s’ajoutent tous, même si la base est lente', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: /^Oeuf cru, riz/ }).click();
    const portions = page.getByRole('group', { name: 'Portions' });
    await portions.getByRole('button', { name: 'Plus' }).evaluate(async (button: HTMLButtonElement) => {
      for (let i = 0; i < 6; i++) {
        button.click();
        await new Promise((resolve) => setTimeout(resolve, 15));
      }
    });
    await expect(field(page, 'Portions')).toHaveValue('4,5');
    await page.waitForTimeout(500);
    await expect(field(page, 'Portions'), 'les réponses de la base ne font pas reculer le chiffre').toHaveValue('4,5');
  });

  test('compteur : au bout, le bouton est grisé', async ({ page }) => {
    await page.goto('./?tab=analysis');
    const counter = page.getByRole('group', { name: 'Compteur' });
    const [less, more] = [counter.getByRole('button', { name: 'Moins' }), counter.getByRole('button', { name: 'Plus' })];
    await more.click();
    await more.click();
    await expect(counter.getByRole('textbox')).toHaveValue('5');
    await expect(more).toBeDisabled();
    await expect(less).toBeEnabled();
  });

  test('pastilles : de vrais boutons radio, au doigt et au clavier', async ({ page }) => {
    await page.goto('./?tab=analysis');
    const chips = page.getByRole('radiogroup', { name: 'Pastilles' });
    await expect(chips.getByRole('radio', { name: 'g', exact: true })).toBeChecked();
    await chips.getByRole('radio', { name: 'œuf sans coquille' }).tap();
    await expect(chips.getByRole('radio', { name: 'œuf sans coquille' })).toBeChecked();
    await chips.getByRole('radio', { name: 'œuf sans coquille' }).press('ArrowRight');
    await expect(chips.getByRole('radio', { name: 'cuillère à soupe rase' })).toBeChecked();
  });

  test('titre modifiable : il grandit avec le nom, et retire l’espace que le clavier d’iOS ajoute', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: /^Oeuf cru, riz/ }).click();
    const name = field(page, 'Nom');
    await name.fill('Salade ');
    const oneLine = (await name.boundingBox())!.height;
    await name.fill('Salade de lentilles, carottes râpées, jambon et une tranche de pain ');
    expect((await name.boundingBox())!.height).toBeGreaterThan(oneLine * 1.8);
    await name.press('Enter');
    await expect(name).toHaveValue('Salade de lentilles, carottes râpées, jambon et une tranche de pain');
  });

  test('jour, heure, section : trois pastilles qui ouvrent un choix', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-24T12:40'));
    await open(page);
    await page.getByRole('button', { name: /^Oeuf cru, riz/ }).click();
    await page.getByLabel('Heure').fill('19:45');
    await expect(page.getByLabel('Heure')).toHaveValue('19:45');
    const section = page.getByRole('combobox', { name: 'Section' });
    await expect(section.getByRole('option')).toHaveText(['Matin', 'Midi', 'Soir']);
    await section.selectOption({ label: 'Soir' });
    await expect(section).toHaveValue('dinner');
    await page.getByRole('button', { name: "Jour, Aujourd'hui" }).click();
    await page.getByRole('button', { name: 'mardi 22 décembre' }).click();
    await expect(page.getByRole('button', { name: 'Jour, mardi 22 décembre' })).toBeVisible();
  });
});

test.describe('annonce', () => {
  test('part après 5 s ; la suivante la remplace', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-24T12:40') });
    await page.goto('./?tab=analysis');
    await page.clock.pauseAt(new Date('2026-12-24T12:41'));
    const status = page.getByRole('status');
    await page.getByRole('button', { name: 'Annonce longue' }).click();
    await page.getByRole('button', { name: 'Annonce', exact: true }).click();
    await expect(status).toHaveText(/^3 entrées copiées/);
    await page.clock.runFor(4900);
    await expect(status).toHaveText(/^3 entrées copiées/);
    await page.clock.runFor(200);
    await expect(status).toBeEmpty();
  });

  test('« Annuler » touché deux fois de suite n’atteint pas ce qu’il y a dessous', async ({ page }) => {
    await page.goto('./?tab=analysis');
    await page.getByRole('button', { name: 'Annonce', exact: true }).click();
    const undo = page.getByRole('button', { name: 'Annuler' });
    await expect(undo).toBeVisible();
    await page.waitForTimeout(350);
    const at = await centre(undo);
    await page.evaluate(() => {
      const touched: string[] = [];
      Object.assign(window, { touched });
      window.addEventListener('click', ({ target }) => touched.push((target as Element).textContent!), true);
    });
    await page.touchscreen.tap(at.x, at.y);
    await page.touchscreen.tap(at.x, at.y);
    await expect(page.getByRole('status')).toBeEmpty();
    expect(await page.evaluate(() => (window as unknown as { touched: string[] }).touched)).toEqual(['Annuler']);
  });

  test('se lit et se touche par-dessus une feuille ouverte', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await page.getByRole('button', { name: "Copier d'hier" }).click();
    await expect(page.getByRole('status')).toContainText('3 entrées copiées');
    await page.getByRole('button', { name: 'Annuler' }).tap();
    await expect(page.getByRole('status')).toBeEmpty();
    await expect(sheet(page)).toBeVisible();
  });
});

test.describe('jours', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-24T12:40') });
    await open(page);
  });
  const title = (page: Page) => page.getByRole('heading', { level: 1 });

  test('J10 balayer le bandeau change de semaine et garde le jour de la semaine', async ({ page }) => {
    await drag(page, { x: 300, y: 80 }, { x: -200 });
    await expect(title(page)).toHaveText('jeudi 31 décembre');
    await expect(page.getByRole('button', { name: 'jeudi 31 décembre', pressed: true })).toBeVisible();
    await page.waitForTimeout(350);
    await drag(page, { x: 100, y: 80 }, { x: 200 });
    await page.waitForTimeout(350);
    await drag(page, { x: 100, y: 80 }, { x: 200 });
    await expect(title(page)).toHaveText('jeudi 17 décembre');
  });

  test('un petit balayage du bandeau le laisse en place, et ne choisit aucun jour', async ({ page }) => {
    await drag(page, { x: 150, y: 80 }, { x: -60 }, { hold: 120 });
    await expect(title(page)).toHaveText("Aujourd'hui");
  });

  test('toucher un jour du bandeau l’affiche', async ({ page }) => {
    await page.getByRole('button', { name: 'mardi 22 décembre' }).tap();
    await expect(title(page)).toHaveText('mardi 22 décembre');
  });

  test('le titre ouvre le calendrier : mois suivant, jour choisi, retour à aujourd’hui', async ({ page }) => {
    await page.getByRole('button', { name: "Aujourd'hui" }).click();
    const calendar = sheet(page, 'Choisir un jour');
    await expect(calendar.getByRole('button', { name: "Aujourd'hui" }), 'déjà affiché').toHaveCount(0);
    await calendar.getByRole('button', { name: 'Mois suivant' }).click();
    await expect(calendar.getByRole('heading', { name: 'janvier 2027' })).toBeVisible();
    await calendar.getByRole('button', { name: 'vendredi 8 janvier' }).click();
    await expect(calendar).toHaveCount(0);
    await expect(title(page)).toHaveText(/^vendredi 8 janvier/);
    await title(page).getByRole('button').click();
    await calendar.getByRole('button', { name: "Aujourd'hui" }).click();
    await expect(title(page)).toHaveText("Aujourd'hui");
  });

  test('le mois se tourne aussi d’un balayage, et son jour se touche ensuite', async ({ page }) => {
    await page.getByRole('button', { name: "Aujourd'hui" }).click();
    const calendar = sheet(page, 'Choisir un jour');
    await page.waitForTimeout(350);
    const grid = await centre(calendar.getByRole('button', { name: 'mercredi 16 décembre' }));
    await drag(page, grid, { x: 170 });
    await expect(calendar.getByRole('heading', { name: 'novembre 2026' })).toBeVisible();
    await page.waitForTimeout(350);
    await calendar.getByRole('button', { name: 'lundi 9 novembre' }).tap();
    await expect(title(page)).toHaveText('lundi 9 novembre');
  });
});

test('calendrier, plusieurs jours : chaque toucher en ajoute ou en retire un', async ({ page }) => {
  await page.goto('./?tab=analysis');
  const day = (name: string, pressed: boolean) => page.getByRole('button', { name, exact: true, pressed });
  await day('vendredi 25 décembre', true).tap();
  await day('dimanche 27 décembre', false).tap();
  await expect(day('vendredi 25 décembre', false)).toBeVisible();
  await expect(day('dimanche 27 décembre', true)).toBeVisible();
  await expect(day('mardi 22 décembre', true), 'les autres restent').toBeVisible();
});

test('J11 le grand chiffre et l’addition se lisent d’un bloc', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '1 328 kcal restantes', exact: true }).tap();
  await expect(page.getByRole('button', { name: '633 kcal mangées', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '1 961 − 633', exact: true })).toBeVisible();
});

test.describe('panneau d’erreur', () => {
  test('texte à copier, sans clé ; rien d’autre ne répond avant de le fermer', async ({ page, context, browserName }) => {
    const chromium = browserName === 'chromium'; // le seul à laisser un essai lire le presse-papiers
    if (chromium) await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('./?tab=analysis');
    await page.getByRole('button', { name: 'Erreur', exact: true }).click();
    const panel = page.getByRole('alertdialog', { name: "Quelque chose n'a pas marché." });
    await expect(panel).toContainText('CHECK constraint failed');
    await expect(panel).not.toContainText('sk-ant');
    await expect(page.getByRole('button')).toHaveCount(2);
    await panel.getByRole('button', { name: 'Copier' }).click();
    await expect(panel.getByRole('button', { name: 'Copié' })).toBeVisible();
    if (chromium) expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Écran : Analyse\s+Code : Error\s+Message : CHECK/);
    await panel.getByRole('button', { name: 'Fermer' }).click();
    await expect(page.getByRole('button', { name: 'Erreur', exact: true })).toBeVisible();
  });
});

test.describe('affichage', () => {
  /** Chaque vue de la galerie : où elle est, et les gestes qui l'ouvrent. */
  const VIEWS: Record<string, [query: string, ...taps: (string | RegExp)[]]> = {
    accueil: ['tab=home'],
    'feuille d’ajout': ['tab=home', /^Ajouter$/],
    calendrier: ['tab=home', "Aujourd'hui"],
    menu: ['tab=home', /^Plus : Oeuf/],
    'entrée, une ligne ouverte': ['tab=home', /^Oeuf cru, riz/, /^Riz blanc/],
    cibles: ['tab=home', /^1.961 − 633$/],
    'fiche d’aliment': ['tab=analysis', "Fiche d'aliment"],
    composants: ['tab=analysis'],
    annonce: ['tab=analysis', 'Annonce longue'],
    confirmation: ['tab=analysis', 'Confirmer'],
    erreur: ['tab=analysis', 'Erreur'],
    icônes: ['tab=settings'],
  };
  // Dans ce WebKit, la hampe du grand chiffre dépasse son bouton de 9 px sans être coupée (overflow visible) : même
  // mesure, même exception que dans recette-ecrans.webkit.spec.ts.
  const INK = /^hors de son cadre : \S+ \([\d\s]+<span>\)$/;
  for (const [name, [query, ...taps]] of Object.entries(VIEWS)) {
    test(`${name} : 44 px sous le doigt, contraste de 4,5, rien de coupé jusqu’à 320 px et 200 % de texte`, async ({ page, browserName }) => {
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' }); // l'iPhone est en sombre, l'appli reste claire (E1)
      for (const [width, text] of [[390, 100], [320, 100], [390, 200], [320, 200]] as const) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`./?${query}&text=${text}`);
        for (const tap of taps) {
          const button = page.getByRole('button', { name: tap });
          await button.evaluate((element) => element.scrollIntoView({ block: 'center' })); // sinon la barre d'onglets le couvre
          await button.click();
        }
        const problems = (await page.evaluate(audit)).filter((problem) => browserName !== 'webkit' || !INK.test(problem));
        expect.soft(problems, `${width} px, texte à ${text} %`).toEqual([]);
      }
    });
  }

  test('mouvement réduit : la feuille est en place aussitôt, et partie aussitôt', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const moving = await page.getByRole('button', { name: 'Ajouter', exact: true }).evaluate((button: HTMLButtonElement) => {
      button.click();
      return document.getAnimations().length;
    });
    expect(moving).toBe(0);
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.querySelectorAll('[role=dialog]').length)).toBe(0);
  });

  test('un seul onglet : pas de barre ; plusieurs : l’onglet affiché est annoncé', async ({ page }) => {
    await page.goto('./?tabs=1');
    await expect(page.getByRole('button', { name: "Aujourd'hui" })).toBeVisible();
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await page.goto('./');
    await expect(page.getByRole('navigation', { name: 'Onglets' }).getByRole('button')).toHaveText(['Accueil', 'Kit', 'Réglages']);
    await expect(page.getByRole('button', { name: 'Accueil' })).toHaveAttribute('aria-current', 'page');
  });

  test('le contour du focus se voit au clavier, jamais après un toucher', async ({ page }) => {
    await open(page);
    const outline = () => page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
    await page.keyboard.press('Tab');
    expect(await outline()).toBe('solid');
    await page.getByRole('button', { name: 'Ajouter', exact: true }).tap();
    await expect(page.getByRole('searchbox')).toBeFocused();
    expect(await outline()).toBe('none');
  });

  test('le texte ne se sélectionne pas, sauf dans un champ et dans l’erreur à copier', async ({ page }) => {
    await page.goto('./?tab=analysis');
    const selection = () => page.evaluate(() => getSelection()!.toString().trim());
    await page.getByRole('heading', { name: 'Boutons' }).dblclick();
    expect(await selection()).toBe('');
    await page.getByRole('button', { name: 'Erreur', exact: true }).click();
    const report = page.getByText('CHECK constraint');
    // Sur un mot : entre deux, WebKit ne prend que l'espace.
    const position = await report.evaluate((element) => {
      const text = element.firstChild!;
      const range = document.createRange();
      range.setStart(text, text.textContent!.indexOf('CHECK'));
      range.setEnd(text, range.startOffset + 5);
      const [word, box] = [range.getBoundingClientRect(), element.getBoundingClientRect()];
      return { x: word.x - box.x + word.width / 2, y: word.y - box.y + word.height / 2 };
    });
    await report.dblclick({ position });
    expect(await selection()).toBe('CHECK');
  });
});

/** Chrome n'a pas de clavier à l'écran : on lui fait dire ce que dit iOS. */
async function fakeKeyboard(page: Page, { height, offsetTop = 0 }: { height: number; offsetTop?: number }) {
  await page.evaluate(
    (values) => {
      for (const [name, value] of Object.entries(values))
        Object.defineProperty(window.visualViewport!, name, { configurable: true, get: () => value });
      window.visualViewport!.dispatchEvent(new Event('resize'));
    },
    { height, offsetTop },
  );
}
