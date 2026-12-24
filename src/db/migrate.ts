import type { Db } from './db.ts';
import { SCHEMA } from './schema.ts';

/** Un changement de schéma. Numérotés à la suite, jamais modifiés une fois publiés (D1). */
export interface Migration {
  to: number;
  sql: string;
}

const MIGRATIONS: readonly Migration[] = [];

/** Version que cette appli sait lire : celle de schema.sql, plus une par migration. */
export const SCHEMA_VERSION = MIGRATIONS.at(-1)?.to ?? 1;

export class NewerDatabaseError extends Error {
  constructor() {
    super('Cette base vient d’une version plus récente de l’appli.');
  }
}

/**
 * À appeler à chaque ouverture, avant toute requête : clés étrangères, création, migrations (D1).
 * `options` ne sert qu'aux tests.
 */
export async function openSchema(
  db: Db,
  { schema = SCHEMA, migrations = MIGRATIONS }: { schema?: string; migrations?: readonly Migration[] } = {},
): Promise<void> {
  await db.script('PRAGMA foreign_keys = ON');
  const read = async () => (await db.get<{ user_version: number }>('PRAGMA user_version'))!.user_version;

  if ((await read()) === 0) {
    // SQLite refuse de changer de journal dans une transaction, et ce réglage est sans effet dans le navigateur.
    const script = schema.replace(/^PRAGMA journal_mode.*$/m, '');
    await db.tx((tx) => tx.script(script));
  }

  const latest = migrations.at(-1)?.to ?? SCHEMA_VERSION;
  const current = await read();
  if (current > latest) throw new NewerDatabaseError();
  for (const { to, sql } of migrations) {
    if (to > current) await db.tx((tx) => tx.script(`${sql};\nPRAGMA user_version = ${to};`));
  }
}
