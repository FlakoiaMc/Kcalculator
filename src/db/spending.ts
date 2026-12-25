import { priceOf, type SpendingRow } from '../core/pricing.ts';
import type { Db } from './db.ts';

export interface AiCall {
  /** Le jour de l'iPhone. */
  day: string;
  at: string;
  purpose: string;
  model: string;
  input: number;
  output: number;
}

/** Garde un appel à Claude, au tarif du jour : un tarif qui change ne réécrit pas le passé (I19). */
export async function recordCall(db: Db, { day, at, purpose, model, input, output }: AiCall): Promise<void> {
  await db.run('INSERT INTO ai_call (day, at, purpose, model, input_tokens, output_tokens, usd) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    ...[day, at, purpose, model, input, output],
    priceOf(model, input, output),
  ]);
}

/** Depuis ce jour compris, par jour et par usage. SUM ignore un prix inconnu : `unknown` le compte. */
export const spendingSince = (db: Db, day: string): Promise<SpendingRow[]> =>
  db.all<SpendingRow>(
    `SELECT day, purpose, COUNT(*) AS calls, COALESCE(SUM(usd), 0) AS usd, SUM(usd IS NULL) AS unknown
     FROM ai_call WHERE day >= ? GROUP BY day, purpose ORDER BY day, purpose`,
    [day],
  );

export const hasSpent = async (db: Db): Promise<boolean> => (await db.get('SELECT 1 FROM ai_call LIMIT 1')) !== undefined;
