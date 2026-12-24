/** Des codes-barres dessinés pour les essais : une photo, ou ce que filme une caméra simulée. */
import { mkdir, open, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { prepareZXingModule, writeBarcode } from 'zxing-wasm/writer';

const wasm = await readFile(createRequire(import.meta.url).resolve('zxing-wasm/writer/zxing_writer.wasm'));
prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(wasm).buffer } });

const FORMATS: Record<number, 'EAN8' | 'UPCA' | 'EAN13'> = { 8: 'EAN8', 12: 'UPCA', 13: 'EAN13' };
const draw = async (code: string) => {
  const drawn = await writeBarcode(code, { format: FORMATS[code.length]!, scale: 4, addQuietZones: true });
  if (drawn.error) throw new Error(`${code} : ${drawn.error}`);
  return drawn;
};

/** Une photo du code, telle que la rend le champ de fichier. */
export async function photoOf(code: string) {
  const { image } = await draw(code);
  return { name: 'code.png', mimeType: 'image/png', buffer: Buffer.from(await image!.arrayBuffer()) };
}

const [WIDTH, HEIGHT, FPS] = [480, 360, 5];

/** Un film y4m : chaque code, ou rien, pendant tant de secondes. Chromium le rejoue du début à chaque ouverture. */
export async function film(path: string, shots: readonly (readonly [code: string | null, seconds: number])[]): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const file = await open(path, 'w');
  try {
    await file.write(`YUV4MPEG2 W${WIDTH} H${HEIGHT} F${FPS}:1 Ip A1:1 C420jpeg\n`);
    for (const [code, seconds] of shots) {
      const picture = Buffer.concat([Buffer.from('FRAME\n'), await frame(code)]);
      for (let i = 0; i < seconds * FPS; i++) await file.write(picture);
    }
  } finally {
    await file.close();
  }
}

/** Gris clair, le code au milieu, sur la moitié de la hauteur. */
async function frame(code: string | null): Promise<Buffer> {
  const picture = Buffer.alloc((WIDTH * HEIGHT * 3) / 2, 128);
  picture.fill(225, 0, WIDTH * HEIGHT);
  if (!code) return picture;
  const { data, width } = (await draw(code)).symbol; // un point par module, sans marge
  const scale = Math.floor((WIDTH * 0.8) / width);
  const left = Math.floor((WIDTH - width * scale) / 2);
  for (let y = HEIGHT / 4; y < (HEIGHT * 3) / 4; y++)
    for (let x = 0; x < width * scale; x++) picture[y * WIDTH + left + x] = data[Math.floor(x / scale)]! ? 225 : 25;
  return picture;
}
