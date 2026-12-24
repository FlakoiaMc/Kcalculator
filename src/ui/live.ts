import { useEffect, useState } from 'react';
import type { Db } from '../db/db.ts';
import { showError } from './errors.ts';
import { useLayer } from './layer.ts';

/** Un écran écrit dans SQLite, puis relit (D2). */
let db: Db;
const queries = new Set<() => void>();

/** App.tsx donne la base au lancement. */
export function connect(next: Db): void {
  db = next;
}

/** La base, sans relecture des écrans : pour ce qu'aucun écran n'affiche. */
export const currentDb = (): Db => db;

/** Lit tout de suite, puis après chaque écriture. Seule la dernière demande a le droit de répondre. */
export function watch<T>(query: (db: Db) => Promise<T>, show: (value: T) => void): () => void {
  let latest = 0;
  const run = async () => {
    const mine = ++latest;
    try {
      const value = await query(db);
      if (mine === latest) show(value);
    } catch (error) {
      if (mine === latest) showError(error);
    }
  };
  queries.add(run);
  void run();
  return () => {
    latest = 0;
    queries.delete(run);
  };
}

/**
 * `undefined` avant la première réponse. Ensuite, l'ancien résultat reste affiché en attendant le nouveau.
 * Un écran qui s'en va ne relit plus : ce qu'on vient de supprimer ne disparaît pas sous les yeux.
 */
export function useLive<T>(query: (db: Db) => Promise<T>, deps: readonly unknown[]): T | undefined {
  const [value, setValue] = useState<T>();
  const { leaving } = useLayer();
  useEffect(() => (leaving ? undefined : watch(query, (next) => setValue(() => next))), [...deps, leaving]);
  return value;
}

/** Relit tous les écrans, quand la base a changé autrement que par write : un import (D7). */
export function refresh(): void {
  for (const run of queries) run();
}

/**
 * Tout ou rien, puis relecture des écrans. Un échec montre le panneau d'erreur et se relance ; les écrans relisent aussi :
 * une panne du stockage laisse parfois l'écriture faite, et la recommencer à l'aveugle la doublerait.
 */
export async function write<T>(job: (tx: Db) => Promise<T>): Promise<T> {
  try {
    return await db.tx(job);
  } catch (error) {
    showError(error);
    throw error;
  } finally {
    refresh();
  }
}
