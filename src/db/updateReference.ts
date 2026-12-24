import { CIQUAL_VERSION } from './ciqual-version.ts';
import { applyReference, readReference, referenceVersion } from './reference.ts';
import type { WebDatabase } from './web.ts';

/** Le fichier n'est pas arrivé : réseau coupé ou faible, serveur en panne. Ça se réessaie, l'appli n'y est pour rien. */
export class DownloadError extends Error {}

async function download(): Promise<Uint8Array> {
  let reason: string;
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}ciqual.sqlite`);
    if (response.ok) return new Uint8Array(await response.arrayBuffer());
    reason = `${response.status}`;
  } catch (error) {
    reason = (error as Error).message;
  }
  throw new DownloadError(`ciqual.sqlite ne se charge pas (${reason}).`);
}

/**
 * Recopie la table Ciqual quand l'appli en apporte une autre (A7). Vrai si elle a changé.
 * Tout tient dans une transaction : coupée, la copie recommence au lancement suivant.
 */
export async function updateReference({ db, openBytes }: WebDatabase): Promise<boolean> {
  if ((await referenceVersion(db)) === CIQUAL_VERSION) return false;
  const file = await openBytes(await download());
  const reference = await readReference(file).finally(() => file.close());
  await applyReference(db, reference);
  return true;
}
