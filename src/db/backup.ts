import { dayLong, daysBetween } from '../core/day.ts';
import { fmt, plural } from '../core/format.ts';
import { BODY_PHOTOS } from './analysis.ts';
import type { Db, SqlValue } from './db.ts';
import { openSchema, type Migration } from './migrate.ts';

/** Sauvegarde et import (D6, D7), sans rien du navigateur. */

/** Étranger, abîmé, ou écrit par une appli plus récente. */
export type Refusal = 'foreign' | 'damaged' | 'newer';

export class BackupError extends Error {
  readonly reason: Refusal;
  constructor(reason: Refusal, cause?: unknown) {
    super(`Sauvegarde refusée : ${reason}`, { cause });
    this.reason = reason;
  }
}

export interface BackupSummary {
  entries: number;
  from: string | null;
  to: string | null;
}

export const backupName = (day: string) => `kcalculator-${day}.db`;

/** `last` : jour du dernier export. Jamais exporté, l'invitation compte depuis le premier repas noté. */
export function backupStatus(last: string | undefined, firstDay: string | null, today: string): { text: string; due: boolean } {
  const since = last ?? firstDay;
  const due = !!since && daysBetween(since, today) > 30;
  if (!last) return { text: 'Aucune sauvegarde.', due };
  const days = daysBetween(last, today);
  const when = days < 1 ? "aujourd'hui" : days === 1 ? 'hier' : `il y a ${fmt(days)} jours`;
  return { text: `Dernière sauvegarde ${when}.`, due };
}

/** Ce que l'import apporte, puis ce qu'il remplace. */
export function describe({ entries, from, to }: BackupSummary, here: BackupSummary): string {
  const count = (n: number) => `${fmt(n)} ${plural(n, 'entrée')}`;
  const incoming = from && to ? `${count(entries)}, ${period(from, to)}.` : 'Aucune entrée.';
  if (!here.entries) return `${incoming} Cet iPhone n'a aucune entrée.`;
  if (here.entries === 1) return `${incoming} L'entrée de cet iPhone sera remplacée.`;
  return `${incoming} Les ${count(here.entries)} de cet iPhone seront remplacées.`;
}

function period(from: string, to: string): string {
  const date = (day: string, today: string) => dayLong(day, today).replace(/^\S+ /, ''); // sans le jour de la semaine
  return from === to ? `le ${date(to, '')}` : `du ${date(from, to)} au ${date(to, '')}`;
}

/** L'en-tête suffit : une vidéo choisie par erreur ne se charge pas en mémoire. */
export const looksLikeSqlite = (head: Uint8Array) =>
  new TextDecoder('latin1').decode(head.subarray(0, 16)) === 'SQLite format 3\0';

/** Une base en mémoire ne sait pas lire le mode WAL, que d'autres outils laissent dans l'en-tête. */
export function withoutWal(bytes: Uint8Array): Uint8Array {
  if (bytes[18] !== 2 && bytes[19] !== 2) return bytes;
  const copy = bytes.slice();
  copy.fill(1, 18, 20);
  return copy;
}

export async function summary(db: Db): Promise<BackupSummary> {
  return (await db.get<BackupSummary>('SELECT COUNT(*) AS entries, MIN(day) AS "from", MAX(day) AS "to" FROM entry'))!;
}

/**
 * Contrôle un fichier ouvert dans une base provisoire, et le met à la version de la base en place, qui sert de modèle :
 * après les migrations, les deux schémas doivent être identiques, sans déclencheur ni table en plus.
 * `migrations` ne sert qu'aux tests.
 */
export async function inspect(candidate: Db, db: Db, migrations?: readonly Migration[]): Promise<BackupSummary> {
  const [latest, model] = [await version(db), await schemaOf(db)];
  try {
    const found = await version(candidate);
    const tables = await candidate.all("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name IN ('entry', 'entry_line', 'app_state')");
    if (found < 1 || tables.length < 3) throw new BackupError('foreign');
    if (found > latest) throw new BackupError('newer');
    if (found === latest && (await schemaOf(candidate)) !== model) throw new BackupError('foreign');
    await checkHealth(candidate);
    await openSchema(candidate, migrations && { migrations });
    if ((await schemaOf(candidate)) !== model) throw new BackupError('foreign');
    return await summary(candidate);
  } catch (error) {
    throw error instanceof BackupError ? error : new BackupError('damaged', error);
  }
}

const version = async (db: Db) => (await db.get<{ user_version: number }>('PRAGMA user_version'))!.user_version;

const schemaOf = async (db: Db) =>
  JSON.stringify(await db.all('SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name'));

async function checkHealth(db: Db): Promise<void> {
  const [first] = await db.all<{ integrity_check: string }>('PRAGMA integrity_check(1)');
  if (first?.integrity_check !== 'ok') throw new BackupError('damaged', first);
  const broken = await db.all('PRAGMA foreign_key_check');
  if (broken.length) throw new BackupError('damaged', broken[0]);
}

/**
 * Tout ou rien, dans une seule transaction, même si l'appli meurt au milieu. `candidate` a passé `inspect`.
 * `lost` : la base a disparu, pas forcément les images. Seul le fichier sait encore lesquelles garder (D12).
 */
export async function replaceAll(db: Db, candidate: Db, { lost = false } = {}): Promise<void> {
  await db.tx(async (tx) => {
    // Les images ne quittent pas l'iPhone : leur liste non plus, sinon le ménage du lancement effacerait celles d'ici.
    const photos = await tx.get<{ value: string }>('SELECT value FROM app_state WHERE key = ?', [BODY_PHOTOS]);
    await tx.script('PRAGMA defer_foreign_keys = ON');
    const tables = await tx.all<{ name: string }>("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY rowid");
    // Les enfants d'abord : vider une table parente ferait reprendre leurs lignes une à une.
    for (const { name } of tables.toReversed()) await tx.run(`DELETE FROM "${name}"`);
    for (const { name } of tables) {
      // table_info tait les colonnes calculées, qui ne s'écrivent pas.
      const columns = (await tx.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', [name])).map((c) => c.name);
      const list = columns.map((column) => `"${column}"`).join(', ');
      const rows = await candidate.all<Record<string, SqlValue>>(`SELECT ${list} FROM "${name}"`);
      await tx.batch(
        `INSERT INTO "${name}" (${list}) VALUES (${columns.map(() => '?').join(', ')})`,
        rows.map((row) => columns.map((column) => row[column]!)),
      );
    }
    // Une saisie en cours au moment de l'export n'a rien à rouvrir ici.
    await tx.run("DELETE FROM app_state WHERE key LIKE 'draft.%'");
    if (lost) return;
    await tx.run('DELETE FROM app_state WHERE key = ?', [BODY_PHOTOS]);
    if (photos) await tx.run('INSERT INTO app_state (key, value) VALUES (?, ?)', [BODY_PHOTOS, photos.value]);
  });
}
