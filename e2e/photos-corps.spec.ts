import { expect, test } from '@playwright/test';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { month, PHOTO, plate } from './decor.ts';

/** Les photos de progression sont parties à l'étape 10 : ce qu'une version d'avant a laissé s'efface. */
test('D12 au lancement, une ancienne photo de progression s’efface, celle d’un repas reste', async ({ page }) => {
  await openApp(page, {
    now: '2026-12-24T14:10',
    seed: async (db) => {
      await month(db);
      await writeState(db, 'body.photos', [{ day: '2026-10-01', file: 'corps.jpg' }]);
    },
  });
  const files = (add?: string) =>
    page.evaluate(
      (add) =>
        new Promise<string[]>((done) => {
          const opening = indexedDB.open('kcalculator-photos', 1);
          opening.onupgradeneeded = () => opening.result.createObjectStore('photos');
          opening.onsuccess = () => {
            const store = opening.result.transaction('photos', 'readwrite').objectStore('photos');
            if (add) store.put(new Uint8Array([255, 216, 255]).buffer, add);
            const asking = store.getAllKeys();
            asking.onsuccess = () => (opening.result.close(), done(asking.result as string[]));
          };
        }),
      add,
    );
  expect(await files('corps.jpg')).toContain('corps.jpg');
  await plate(page); // range la photo du repas, puis relance l'appli
  await expect.poll(() => files()).toEqual([PHOTO]);
  await expect(page.getByRole('main').locator('img')).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Progrès' }).click();
  await expect(page.getByRole('heading', { name: 'Courbe de poids' })).toBeVisible();
  await expect(page.getByText(/photo/i)).toHaveCount(0);
});
