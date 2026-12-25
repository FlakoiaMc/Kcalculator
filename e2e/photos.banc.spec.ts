/** La réduction des photos (I2) et leur rangement (D12), dans les deux moteurs, sur le code servi par le banc. */
import { expect, test, type Page } from '@playwright/test';

const load = async (page: Page) => {
  await page.goto('./');
  await page.evaluate(async () => {
    const at = '/Kcalculator/src/ai/';
    Object.assign(window, await import(/* @vite-ignore */ `${at}image.ts`), await import(/* @vite-ignore */ `${at}photos.ts`));
  });
};
declare global {
  interface Window {
    reducePhoto: (file: Blob) => Promise<Blob>;
    savePhoto: (photo: Blob) => Promise<string>;
    loadPhoto: (name: string) => Promise<Blob | undefined>;
    sweepPhotos: (kept: readonly string[]) => Promise<void>;
  }
}

/**
 * Une photo couchée, moitié gauche rouge, moitié droite bleue, avec un bloc EXIF : orientation 6 (à tourner d'un quart de
 * tour) et une position. Rend ce que reducePhoto en fait.
 */
const reduce = (page: Page, width: number, height: number) =>
  page.evaluate(async ([width, height]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#f00';
    pen.fillRect(0, 0, width / 2, height);
    pen.fillStyle = '#00f';
    pen.fillRect(width / 2, 0, width / 2, height);
    const plain = new Uint8Array(await (await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob!), 'image/jpeg', 0.9))).arrayBuffer());
    // En-tête TIFF, puis un répertoire de deux champs : Orientation = 6, et GPSInfo vers un répertoire qui dit « N ».
    const tiff = [
      ...[0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 2],
      ...[0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0],
      ...[0x88, 0x25, 0, 4, 0, 0, 0, 1, 0, 0, 0, 38, 0, 0, 0, 0],
      ...[0, 1, 0, 1, 0, 2, 0, 0, 0, 2, 0x4e, 0, 0, 0, 0, 0, 0, 0],
    ];
    const exif = [...[...'Exif\0\0'].map((char) => char.charCodeAt(0)), ...tiff];
    const file = new Blob([plain.slice(0, 2), new Uint8Array([0xff, 0xe1, 0, exif.length + 2, ...exif]), plain.slice(2)], { type: 'image/jpeg' });
    const small = await window.reducePhoto(file);
    const image = await createImageBitmap(small);
    const out = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d')!;
    out.drawImage(image, 0, 0);
    const colour = (y: number) => [...out.getImageData(image.width / 2, y, 1, 1).data].slice(0, 3).map((x) => (x > 128 ? 1 : 0)).join('');
    const text = new TextDecoder('latin1');
    return {
      ...{ type: small.type, size: [image.width, image.height], top: colour(10), bottom: colour(image.height - 10) },
      exif: [text.decode(await file.arrayBuffer()), text.decode(await small.arrayBuffer())].map((bytes) => bytes.includes('Exif')),
    };
  }, [width, height] as const);

test('I2 une photo est ramenée à 1 344 px, en JPEG, dans le bon sens, sans EXIF ni position', async ({ page }) => {
  await load(page);
  expect(await reduce(page, 4032, 3024)).toEqual({ type: 'image/jpeg', size: [1008, 1344], top: '100', bottom: '001', exif: [true, false] });
});

test('I2 une petite photo n’est pas agrandie', async ({ page }) => {
  await load(page);
  expect((await reduce(page, 400, 200)).size).toEqual([200, 400]);
});

test('I2 un fichier qui n’est pas une image lève une erreur', async ({ page }) => {
  await load(page);
  await expect(page.evaluate(() => window.reducePhoto(new Blob(['texte'])))).rejects.toThrow('Image illisible.');
});

test('D12 une photo rangée se relit après un rechargement ; celles qu’aucune entrée ne cite s’effacent', async ({ page }) => {
  await load(page);
  const names = await page.evaluate(async () => [
    await window.savePhoto(new Blob(['une'], { type: 'image/jpeg' })),
    await window.savePhoto(new Blob(['deux'], { type: 'image/jpeg' })),
  ]);
  expect(new Set(names).size).toBe(2);
  await load(page);
  const read = () =>
    page.evaluate(async (names) => {
      const blobs = await Promise.all([...names, 'absente'].map(window.loadPhoto));
      return Promise.all(blobs.map(async (blob) => blob && [blob.type, await blob.text()]));
    }, names);
  expect(await read()).toEqual([['image/jpeg', 'une'], ['image/jpeg', 'deux'], undefined]);
  await page.evaluate(([, second]) => window.sweepPhotos([second!]), names);
  expect(await read()).toEqual([undefined, ['image/jpeg', 'deux'], undefined]);
});
