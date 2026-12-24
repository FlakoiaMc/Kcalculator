import { CIQUAL_VERSION } from './ciqual-version.ts';
import { applyReference, readReference, referenceVersion } from './reference.ts';
import type { WebDatabase } from './web.ts';

/**
 * Recopie la table Ciqual quand l'appli en apporte une autre (A7). Vrai si elle a changé.
 * Tout tient dans une transaction : coupée, la copie recommence au lancement suivant.
 */
export async function updateReference({ db, openBytes }: WebDatabase): Promise<boolean> {
  if ((await referenceVersion(db)) === CIQUAL_VERSION) return false;
  const response = await fetch(`${import.meta.env.BASE_URL}ciqual.sqlite`);
  if (!response.ok) throw new Error(`ciqual.sqlite ne se charge pas (${response.status}).`);
  const file = await openBytes(new Uint8Array(await response.arrayBuffer()));
  const reference = await readReference(file).finally(() => file.close());
  await applyReference(db, reference);
  return true;
}
