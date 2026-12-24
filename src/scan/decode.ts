import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

/** Un code reste net bien en dessous de la taille d'une photo, et la lecture va dix fois plus vite. */
const MAX_SIDE = 2000;

type Reader = typeof import('zxing-wasm/reader');
let reader: Promise<Reader> | undefined;

/** Le lecteur pèse 1 Mo : il ne se charge qu'à l'ouverture du scanner, depuis l'appli et jamais depuis un autre site. */
export function prepareReader(): Promise<Reader> {
  reader ??= load().catch((error: unknown) => {
    reader = undefined; // la prochaine ouverture réessaie
    throw error;
  });
  return reader;
}

async function load(): Promise<Reader> {
  const module = await import('zxing-wasm/reader');
  await module.prepareZXingModule({ overrides: { locateFile: () => wasmUrl }, fireImmediately: true });
  return module;
}

/** Le code EAN-13 ou EAN-8 d'une image, tel qu'imprimé. Un UPC à 12 chiffres se lit comme un EAN-13. null : aucun. */
export async function readCode(image: ImageData | Blob): Promise<string | null> {
  const { readBarcodes } = await prepareReader();
  const pixels = image instanceof Blob ? await pixelsOf(image) : image;
  if (!pixels) return null;
  const [found] = await readBarcodes(pixels, { formats: ['EAN13', 'EAN8'], maxNumberOfSymbols: 1, tryInvert: false });
  return found?.text ?? null;
}

/** Le navigateur ouvre ce que zxing ne connaît pas (HEIC) et remet la photo à l'endroit. null : pas une image. */
async function pixelsOf(photo: Blob): Promise<ImageData | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(photo);
  } catch {
    return null;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const pixels = grab(document.createElement('canvas'), bitmap, bitmap.width * scale, bitmap.height * scale);
  bitmap.close();
  return pixels;
}

export function grab(canvas: HTMLCanvasElement, source: CanvasImageSource, width: number, height: number): ImageData {
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
