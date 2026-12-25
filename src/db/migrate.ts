import type { Db } from './db.ts';
import { MIGRATION_3 } from './migration-3.ts';
import { SCHEMA } from './schema.ts';

/** Un changement de schéma. Numérotés à la suite, jamais modifiés une fois publiés (D1). */
export interface Migration {
  to: number;
  sql: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    to: 2,
    // Un appel à Claude, au tarif du jour, figé comme les valeurs d'une ligne ; et la relecture d'une photo.
    sql: `
CREATE TABLE ai_call (
  id            INTEGER PRIMARY KEY,
  day           TEXT NOT NULL,
  at            TEXT NOT NULL,
  purpose       TEXT NOT NULL,
  model         TEXT NOT NULL,
  input_tokens  INTEGER NOT NULL CHECK (input_tokens >= 0),
  output_tokens INTEGER NOT NULL CHECK (output_tokens >= 0),
  usd           REAL CHECK (usd >= 0)
) STRICT;
CREATE INDEX ai_call_day ON ai_call (day);
ALTER TABLE analysis ADD COLUMN checked INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1))`,
  },
  {
    to: 3,
    // D14, puis la masse grasse d'une pesée, demandée pendant la construction (S25).
    sql: `${MIGRATION_3}
ALTER TABLE weighing ADD COLUMN body_fat REAL CHECK (body_fat BETWEEN 3 AND 60)`,
  },
];

/** Version que cette appli sait lire : celle de schema.sql, plus une par migration. */
export const SCHEMA_VERSION = MIGRATIONS.at(-1)?.to ?? 1;

export class NewerDatabaseError extends Error {
  constructor() {
    super('Cette base vient d’une version plus récente de l’appli.');
  }
}

const versionOf = async (db: Db) => (await db.get<{ user_version: number }>('PRAGMA user_version'))!.user_version;

/** Encore sans schéma : jamais servie, ou disparue. */
export const isBlank = async (db: Db): Promise<boolean> => (await versionOf(db)) === 0;

/**
 * À appeler à chaque ouverture, avant toute requête : clés étrangères, effacement réel, création, migrations (D1).
 * `fill` remplit une base neuve dans la transaction qui la crée. `schema` et `migrations` ne servent qu'aux tests.
 */
export async function openSchema(
  db: Db,
  {
    schema = SCHEMA,
    migrations = MIGRATIONS,
    fill,
  }: { schema?: string; migrations?: readonly Migration[]; fill?: (tx: Db) => Promise<void> } = {},
): Promise<void> {
  // secure_delete : sinon un repas supprimé resterait lisible dans les octets de l'export (D6).
  await db.script('PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON');
  if (await isBlank(db)) {
    // SQLite refuse de changer de journal dans une transaction, et ce réglage est sans effet dans le navigateur.
    const script = schema.replace(/^PRAGMA journal_mode.*$/m, '');
    await db.tx(async (tx) => {
      await tx.script(script);
      await fill?.(tx);
    });
  }

  const latest = migrations.at(-1)?.to ?? SCHEMA_VERSION;
  const current = await versionOf(db);
  if (current > latest) throw new NewerDatabaseError();
  for (const { to, sql } of migrations) {
    if (to > current) await db.tx((tx) => tx.script(`${sql};\nPRAGMA user_version = ${to};`));
  }
}
