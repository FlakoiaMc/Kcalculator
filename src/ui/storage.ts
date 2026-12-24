/** Dans localStorage, pas dans la base : c'est l'affaire de cet iPhone, une sauvegarde importée n'en sait rien. */
const ASKED = 'kcal.persist';

let answer: Promise<void> | undefined;

/** Stockage durable (D9) : demandé au premier lancement, par App.tsx. Un refus se lit dans Réglages, sans redemander. */
export function askPersistence(): Promise<void> {
  return (answer ??= ask());
}

async function ask(): Promise<void> {
  try {
    if (localStorage.getItem(ASKED)) return;
    await navigator.storage.persist();
    localStorage.setItem(ASKED, '1');
  } catch {
    // Pas de réponse : la question se repose au prochain lancement.
  }
}

/** Accordé ou non. Sans réponse du navigateur : null, ou une promesse qui attend toujours. */
export async function isPersistent(): Promise<boolean | null> {
  await askPersistence();
  try {
    return await navigator.storage.persisted();
  } catch {
    return null;
  }
}
