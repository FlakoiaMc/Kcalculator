/** Le frigo face à ses maquettes (partie 6) : la même photo, les mêmes aliments. Les recettes, elles, sont celles de l'essai : on y compare la disposition. */
import { expect, test, type Page } from '@playwright/test';
import type { AiFridge } from '../src/core/ai.ts';
import { writeState } from '../src/db/state.ts';
import { putInStock } from '../src/db/stock.ts';
import { fakeClaude } from './claude.ts';
import { openDay, shoot } from './maquette.ts';

test.use({ viewport: { width: 390, height: 844 } });

/** Les cadres de la maquette, écrits pour une photo large de 390 ; Claude la reçoit large de 794. */
const box = (x1: number, y1: number, x2: number, y2: number) => {
  const [a, b, c, d] = [x1, y1, x2, y2].map((side) => Math.round((side * 794) / 390));
  return { x1: a!, y1: b!, x2: c!, y2: d! };
};
const NONE = box(0, 0, 0, 0);
const FOODS: [string, ReturnType<typeof box>][] = [
  ['épinard', box(5, 254, 161, 435)],
  ['chou rouge', box(183, 5, 332, 80)],
  ['poivron rouge', box(14, 9, 222, 91)],
  ['tomate', box(318, 0, 390, 60)],
  ['laitue', box(165, 330, 235, 370)],
  ['orange', box(188, 519, 288, 618)],
  ['citron', NONE],
  ['pomme', NONE],
  ['œuf', NONE],
];
const SEEN: AiFridge = {
  ...{ statut: 'ok', message: '' },
  aliments: FOODS.map(([nom, boite]) => ({ nom, termes: [], alternatives: [], marque: '', photo: 1, boite })),
};
const CUPBOARD = ["huile d'olive", 'riz', 'pâtes', 'quinoa', 'pois chiche', 'oignon', 'ail', 'lait de coco', 'cumin', 'curry', 'farine', 'moutarde'];

/** Le frigo de la maquette, photographié pour de vrai. */
async function scan(page: Page): Promise<void> {
  await fakeClaude(page, () => SEEN);
  await openDay(page, undefined, {
    library: true,
    also: async (db) => {
      await writeState(db, 'cupboard.filled', true);
      await putInStock(db, CUPBOARD.map((key) => ({ place: 'cupboard', key, name: key.charAt(0).toUpperCase() + key.slice(1), food_id: null, seen_on: null })));
    },
  });
  await page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
  await page.getByRole('button', { name: /^Scanner mon frigo/ }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Photographier' }).click()]);
  await chooser.setFiles('doc/specs/v2/maquettes/images/frigo.jpg');
  await expect(page.getByRole('heading', { name: '9 aliments reconnus' })).toBeVisible();
  await page.waitForLoadState('networkidle');
}

test('F3 Frigo : la photo, ses cadres, quatre étiquettes, neuf aliments', async ({ page }) => {
  await scan(page);
  await expect(page.getByRole('group', { name: 'Photo du frigo' }).getByRole('button')).toHaveCount(6);
  await shoot(page, 'Frigo');
});

test('F4 F5 Frigo-contenu : neuf tuiles, puis les placards', async ({ page }) => {
  await scan(page);
  await page.getByRole('button', { name: 'Corriger' }).click();
  await expect(page.getByRole('list', { name: 'Dans mon frigo' }).getByRole('listitem')).toHaveCount(9);
  await page.waitForLoadState('networkidle');
  await shoot(page, 'Frigo-contenu');
});

test('F6 Frigo-recettes : tout est là, puis une ou deux choses', async ({ page }) => {
  await scan(page);
  await page.getByRole('button', { name: 'Voir les recettes possibles' }).click();
  await expect(page.getByRole('heading', { name: 'Tout est là' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await shoot(page, 'Frigo-recettes');
});
