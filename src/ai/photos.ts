/** Les photos réduites, dans IndexedDB 'kcalculator-photos' (D12). La base ne garde que leur nom. */
async function store<T>(mode: IDBTransactionMode, job: (photos: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const opening = indexedDB.open('kcalculator-photos', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore('photos');
  await new Promise((resolve, reject) => {
    opening.onsuccess = resolve;
    opening.onerror = () => reject(opening.error);
  });
  try {
    const transaction = opening.result.transaction('photos', mode, { durability: 'strict' });
    const request = job(transaction.objectStore('photos'));
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
    return request.result;
  } finally {
    opening.result.close();
  }
}

/** Rend le nom à garder dans la base : entry.photo_file, ou la liste des photos de progression. */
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
