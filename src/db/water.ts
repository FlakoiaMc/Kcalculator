import type { Db } from './db.ts';

/** L'eau du jour, en ml (S9). */
export async function waterOn(db: Db, day: string): Promise<number> {
  return (await db.get<{ ml: number }>('SELECT ml FROM water WHERE day = ?', [day]))?.ml ?? 0;
}

export async function addWater(db: Db, day: string, ml: number): Promise<void> {
  await db.run('INSERT INTO water (day, ml) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET ml = ml + excluded.ml', [day, ml]);
}

/** Zéro efface la ligne du jour. */
export async function setWater(db: Db, day: string, ml: number): Promise<void> {
  if (ml === 0) await db.run('DELETE FROM water WHERE day = ?', [day]);
  else await db.run('INSERT INTO water (day, ml) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET ml = excluded.ml', [day, ml]);
}
