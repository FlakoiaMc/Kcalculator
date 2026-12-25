/**
 * L'appli dans la journée des maquettes (partie 6, « Contrôle d'image ») : mêmes repas, mêmes chiffres. Chaque écran se photographie sous le
 * nom de sa maquette, dans .captures/maquettes/ ; `npm run maquettes -- <motif>` les compare. Les autres écrans ont leur fichier à eux :
 * maquettes-repas.spec.ts, maquettes-recettes.spec.ts…
 */
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { openDay, shoot } from './maquette.ts';

test.use({ viewport: { width: 390, height: 844 } });

/** Un repas tient son pastel de son numéro, sur sept : ceux de la maquette commencent à un multiple de sept, ici de 5 à 105. */
const also = (db: Db) =>
  db.tx(async (tx) => {
    await tx.run('PRAGMA defer_foreign_keys = ON');
    for (const [table, column] of [['entry_line', 'entry_id'], ['entry', 'id']] as const) await tx.run(`UPDATE ${table} SET ${column} = ${column} + 100`);
  });
const open = (page: Page, evening?: 'soir noté' | 'budget dépassé') => openDay(page, evening, { also });

const headline = (page: Page) => page.locator('main button', { hasText: /kcal (restantes|de trop)/ }).first();

/** L'accueil défilé : la section Matin au même endroit que sur la maquette. */
async function scrollToJournal(page: Page): Promise<void> {
  await page.evaluate(() => {
    const scroller = document.querySelector('main [data-scroll]')!;
    scroller.scrollTop += [...scroller.querySelectorAll('h2')].find((title) => title.textContent === 'Matin')!.closest('section')!.getBoundingClientRect().top - 156;
  });
  await expect(page.getByRole('button', { name: /^Aujourd'hui.*kcal/ })).toBeVisible();
}

/** La carte de la jauge, seule sur le fond de l'écran, comme sur sa planche. */
async function gaugeAlone(page: Page, name: string): Promise<void> {
  await page.evaluate(() => {
    const card = document.querySelector('svg[data-blocks]')!.parentElement!.parentElement!.cloneNode(true) as HTMLElement;
    card.style.cssText = 'position:absolute;left:16px;top:16px;width:358px;height:298px;padding:18px;gap:14px;z-index:9';
    const main = document.querySelector('main')!;
    main.replaceChildren(card);
    document.querySelector<HTMLElement>('nav')!.hidden = true;
  });
  await shoot(page, name, { x: 0, y: 0, width: 390, height: 330 });
}

test('J32 Main : 920 kcal restantes, 3 blocs beurre, 8 ciel, 9 vides', async ({ page }) => {
  await open(page);
  await expect(headline(page)).toHaveText(/^920/);
  await expect(page.locator('svg[data-blocks]').first()).toHaveAttribute('data-blocks', /^(morning ?){3}(noon ?){8}(empty ?){9}$/);
  await shoot(page, 'Main');
  await gaugeAlone(page, 'Jauge-reste');
});

test('J25 Accueil-reperes : le score, puis fibres, sucres et sel', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: /^Page suivante/ }).click();
  await expect(page.getByRole('button', { name: /^Score du jour : 41/ })).toBeInViewport({ ratio: 1 });
  await shoot(page, 'Accueil-reperes');
});

test('J33 Accueil-journal : le bandeau réduit et les trois sections', async ({ page }) => {
  await open(page);
  await scrollToJournal(page);
  await shoot(page, 'Accueil-journal');
});

test('J32 Journal-soir et Jauge-soir : la moussaka notée, 577 kcal restantes', async ({ page }) => {
  await open(page, 'soir noté');
  await expect(headline(page)).toHaveText(/^577/);
  await scrollToJournal(page);
  await shoot(page, 'Journal-soir');
  await gaugeAlone(page, 'Jauge-soir');
});

test('E4 Accueil-depasse, Journal-depasse et Jauge-trop : 120 kcal de trop, hachurées', async ({ page }) => {
  await open(page, 'budget dépassé');
  await expect(headline(page)).toHaveText(/^120kcal de trop$/);
  await shoot(page, 'Accueil-depasse');
  await scrollToJournal(page);
  await shoot(page, 'Journal-depasse');
  await gaugeAlone(page, 'Jauge-trop');
});
