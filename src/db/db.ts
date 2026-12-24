/**
 * L'interface de la base. Deux moteurs derrière : un worker SQLite dans l'appli, node:sqlite dans les tests.
 * Les requêtes (journal.ts, foods.ts…) ne connaissent qu'elle.
 */

export type SqlValue = string | number | null | Uint8Array;
export type Params = readonly SqlValue[];
export type Row = Record<string, SqlValue>;

export interface RunResult {
  changes: number;
  lastId: number;
}

/** Une connexion nue : chaque appel part aussitôt, dans l'ordre. */
export interface RawDb {
  all(sql: string, params?: Params): Promise<Row[]>;
  run(sql: string, params?: Params): Promise<RunResult>;
  /** La même requête pour chaque jeu de paramètres, en un seul aller-retour. */
  batch(sql: string, rows: readonly Params[]): Promise<{ changes: number }>;
  /** Plusieurs instructions séparées par « ; », sans paramètre. */
  script(sql: string): Promise<void>;
  close(): Promise<void>;
}

export interface Db extends Omit<RawDb, 'all'> {
  all<T = Row>(sql: string, params?: Params): Promise<T[]>;
  get<T = Row>(sql: string, params?: Params): Promise<T | undefined>;
  /**
   * Tout ou rien. Les autres appels attendent la fin de la transaction.
   * Dans `fn`, n'utilise que `tx` : la connexion extérieure attendrait la fin de `fn`, qui l'attendrait.
   * Une transaction dans une transaction devient un point de reprise.
   */
  tx<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}
