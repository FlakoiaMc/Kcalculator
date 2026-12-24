import type { WebDatabase } from '../db/web.ts';

/** Le moteur ouvert au lancement, pour ce qui dépasse une requête : export, import, base provisoire. */
let current: WebDatabase;

export function setDatabase(database: WebDatabase): void {
  current = database;
}

export const database = (): WebDatabase => current;
