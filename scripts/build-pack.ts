/** « npm run pack » : refait public/produits_fr.sqlite et sa version (P10). « npm run pack -- <fichier> » lit un autre export. */
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { createGunzip } from 'node:zlib';
import { readExport } from './pack/read.ts';
import { buildPack } from './pack/write.ts';

const URL_EXPORT = 'https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz';
const LIMIT = 50_000;
const MAX_BYTES = 15_000_000;
const BLOCK = 1024 * 1024;

const root = join(import.meta.dirname, '..');
const [given] = process.argv.slice(2);
const source = given ? resolve(process.env.INIT_CWD ?? '.', given) : join(root, '.cache/off/en.openfoodfacts.org.products.csv.gz');
if (!given && !existsSync(source)) await download(source);

// pipeline ferme le tout si le fichier est illisible ou coupé : rien n'est alors écrit.
const { products, counts } = await pipeline(
  createReadStream(source, { highWaterMark: BLOCK }),
  createGunzip({ chunkSize: BLOCK }),
  (chunks: AsyncIterable<Uint8Array>) => readExport(chunks, LIMIT),
);
console.log(counts);
if (!products.length) throw new Error('aucun produit retenu : est-ce bien un export d’Open Food Facts ?');

let kept = products;
let pack = buildPack(kept);
while (pack.bytes.length > MAX_BYTES) {
  // Par milliers, un peu sous la proportion : les moins scannés partent.
  kept = kept.slice(0, Math.floor((kept.length * MAX_BYTES) / pack.bytes.length / 1000 - 0.1) * 1000);
  pack = buildPack(kept);
}

writeFileSync(join(root, 'public/produits_fr.sqlite'), pack.bytes);
writeFileSync(
  join(root, 'src/db/pack-version.ts'),
  `/** Écrit par « npm run pack » : la version de public/produits_fr.sqlite et son nombre de produits, connus sans le télécharger (P11). */
export const PACK_VERSION = '${pack.version}';
export const PACK_PRODUCTS = ${kept.length};
`,
);
console.log(`${kept.length} produits, ${(pack.bytes.length / 1e6).toFixed(1)} Mo, version ${pack.version}, dernier scanné ${kept.at(-1)!.scans} fois`);

async function download(path: string) {
  console.log(`Téléchargement de ${URL_EXPORT}, 1,5 Go`);
  const answer = await fetch(URL_EXPORT);
  if (!answer.ok || !answer.body) throw new Error(`Open Food Facts répond ${answer.status}`);
  mkdirSync(dirname(path), { recursive: true });
  // Sous un nom provisoire : un téléchargement coupé ne passe pas pour l'export.
  await pipeline(Readable.fromWeb(answer.body as ReadableStream), createWriteStream(`${path}.part`));
  renameSync(`${path}.part`, path);
}
