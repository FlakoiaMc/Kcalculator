/**
 * Une lecture ou une écriture dans une base d'IndexedDB, ouverte le temps qu'elle dure : iOS coupe parfois celle qu'on garde ouverte.
 * Rend le résultat de la requête que `job` rend, une fois tout écrit.
 */
export async function inBase<T>(
  name: string, stores: readonly string[], mode: IDBTransactionMode, job: (transaction: IDBTransaction) => IDBRequest<T>,
  durability: IDBTransactionDurability = 'relaxed',
): Promise<T> {
  const opening = indexedDB.open(name, 1);
  opening.onupgradeneeded = () => stores.forEach((store) => opening.result.createObjectStore(store));
  await new Promise((resolve, reject) => {
    opening.onsuccess = resolve;
    opening.onerror = () => reject(opening.error);
  });
  try {
    const transaction = opening.result.transaction(stores, mode, { durability });
    const request = job(transaction);
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
    return request.result;
  } finally {
    opening.result.close();
  }
}

/** Les photos réduites, dans IndexedDB 'kcalculator-photos' (D12). La base ne garde que leur nom. */
const store = <T>(mode: IDBTransactionMode, job: (photos: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
  inBase('kcalculator-photos', ['photos'], mode, (transaction) => job(transaction.objectStore('photos')), 'strict');

/** Rend le nom à garder dans la base : entry.photo_file. */
export async function savePhoto(photo: Blob): Promise<string> {
  const name = `${crypto.randomUUID()}.jpg`;
  const bytes = await photo.arrayBuffer(); // des octets : Safari a perdu des Blob rangés tels quels
  await store('readwrite', (photos) => photos.put(bytes, name));
  return name;
}

export async function loadPhoto(name: string): Promise<Blob | undefined> {
  const bytes = await store<ArrayBuffer | undefined>('readonly', (photos) => photos.get(name));
  return bytes && new Blob([bytes], { type: 'image/jpeg' });
}

/** Efface celles que rien ne cite. Au lancement, avant qu'une nouvelle photo puisse être rangée. */
export async function sweepPhotos(kept: readonly string[]): Promise<void> {
  const names = await store('readonly', (photos) => photos.getAllKeys());
  for (const name of names) if (!kept.includes(name as string)) await store('readwrite', (photos) => photos.delete(name));
}
