import { inBase } from '../../ai/photos.ts';

/**
 * Les images vues, d'aliments, d'emballages et de plats (D15), dans IndexedDB 'kcalculator-images' : ni dans la base, ni dans l'export. À part
 * des photos de repas, que rien ne remplacerait : celles-ci reviennent du réseau.
 */
const LIMIT = 50 * 2 ** 20;
/** Un peu de place quand il en manque : sinon, chaque nouvelle image relirait toute la liste pour en effacer une. */
const ROOM = 45 * 2 ** 20;
const DAY = 24 * 3600_000;

/** À part des octets : la liste se lit sans charger cinquante mégaoctets. `seen` : quand elle a servi, à un jour près. */
interface About {
  size: number;
  seen: number;
  type: string;
}
interface Kept extends Pick<About, 'size' | 'seen'> {
  address: string;
}

const run = <T>(mode: IDBTransactionMode, job: (about: IDBObjectStore, bytes: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
  inBase('kcalculator-images', ['about', 'bytes'], mode, (transaction) => job(transaction.objectStore('about'), transaction.objectStore('bytes')));

const weight = (kept: readonly Kept[]) => kept.reduce((sum, { size }) => sum + size, 0);

/** Les adresses à effacer pour tenir dans `limit` : les plus anciennes, et pas une de plus. */
export function oldest(kept: readonly Kept[], limit: number): string[] {
  let total = weight(kept);
  const gone: string[] = [];
  for (const { address, size } of kept.toSorted((a, b) => a.seen - b.seen)) {
    if (total <= limit) break;
    total -= size;
    gone.push(address);
  }
  return gone;
}

async function list(): Promise<Kept[]> {
  let addresses!: IDBRequest<IDBValidKey[]>;
  const all = await run<About[]>('readonly', (about) => ((addresses = about.getAllKeys()), about.getAll()));
  return all.map(({ size, seen }, i) => ({ address: String(addresses.result[i]), size, seen }));
}

/** Une image déjà vue ; undefined : elle n'est pas ici. */
export async function keptImage(address: string): Promise<Blob | undefined> {
  let known!: IDBRequest<About | undefined>;
  const contents = await run<ArrayBuffer | undefined>('readonly', (about, bytes) => ((known = about.get(address)), bytes.get(address)));
  const about = known.result;
  if (!about || !contents) return undefined;
  if (Date.now() - about.seen > DAY) void run('readwrite', (all) => all.put({ ...about, seen: Date.now() }, address)).catch(() => undefined);
  return new Blob([contents], { type: about.type });
}

/** Ce qu'elles pèsent : lu une fois par lancement, puis tenu à jour. Chaque écriture attend la précédente. */
let total: Promise<number> | undefined;
export const imagesSize = (): Promise<number> => (total ??= list().then(weight));

function change(job: (before: number) => Promise<number>): Promise<unknown> {
  const next = imagesSize().then(job);
  total = next;
  return next.catch(() => (total = undefined)); // la place manque, ou la base ne répond plus : l'image se montre quand même
}

export const keepImage = (address: string, image: Blob): Promise<unknown> =>
  change(async (before) => {
    const contents = await image.arrayBuffer(); // des octets : Safari a perdu des Blob rangés tels quels
    const about: About = { size: contents.byteLength, seen: Date.now(), type: image.type };
    const left = before + about.size > LIMIT ? await makeRoom() : before;
    await run('readwrite', (all, bytes) => (bytes.put(contents, address), all.put(about, address)));
    return left + about.size;
  });

/** Efface les plus anciennes ; rend ce que pèsent les autres. */
async function makeRoom(): Promise<number> {
  const kept = await list();
  const gone = new Set(oldest(kept, ROOM));
  await run('readwrite', (about, bytes) => {
    for (const address of gone) (about.delete(address), bytes.delete(address));
    return about.count();
  });
  return weight(kept.filter(({ address }) => !gone.has(address)));
}

export const forgetImages = (): Promise<unknown> =>
  change(async () => {
    await run('readwrite', (about, bytes) => (bytes.clear(), about.clear()));
    return 0;
  });
