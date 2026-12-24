import type { Db } from './db.ts';

/** Table app_state : réglages et brouillons, en JSON (D4). Rien d'écrit : undefined. */
export async function readState<T>(db: Db, key: string): Promise<T | undefined> {
  const row = await db.get<{ value: string }>('SELECT value FROM app_state WHERE key = ?', [key]);
  return row && (JSON.parse(row.value) as T);
}

export async function writeState(db: Db, key: string, value: unknown): Promise<void> {
  await db.run(
    `INSERT INTO app_state (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, JSON.stringify(value)],
  );
}

export async function clearState(db: Db, key: string): Promise<void> {
  await db.run('DELETE FROM app_state WHERE key = ?', [key]);
}
