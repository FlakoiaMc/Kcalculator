/**
 * Le moteur SQLite de l'appli, dans son worker. web.ts lui parle par messages.
 * Deux stockages : des fichiers OPFS, ou une base en mémoire recopiée dans IndexedDB après chaque écriture.
 */
import sqlite3InitModule, { type Database, type PreparedStatement, type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import type { Params, Row, RunResult, SqlValue } from './db.ts';
import type { StorageKind } from './web.ts';

const FOLDER = '.kcalculator';
const FILE = '/kcalculator.db';
/** Un fichier encore tenu par une page qui se ferme : le nom de Chromium, puis celui de WebKit. */
const HELD = ['NoModificationAllowedError', 'InvalidStateError'];

let sqlite3: Sqlite3Static;
/** Les bases ouvertes. La première est celle de l'utilisateur, les suivantes sont provisoires (openBytes). */
const databases: Database[] = [];
/** En repli, la dernière copie faite dans IndexedDB, et si la base en mémoire a changé depuis. */
let saved: Uint8Array | undefined;
let changed = false;

const operations = {
  /** `place` : où la base est née, si on le sait. Elle y reste, même en panne : une erreur vaut mieux qu'une base vide. */
  async open(place?: StorageKind): Promise<StorageKind> {
    await lock();
    sqlite3 = await sqlite3InitModule();
    const copy = place === 'opfs' ? undefined : await store<Uint8Array | undefined>('readonly', (files) => files.get('base'));
    if (!copy && place !== 'indexeddb') {
      const inFiles = place === 'opfs' || (await hasFolder());
      try {
        databases[0] = await openFile();
        return 'opfs';
      } catch (error) {
        if (HELD.includes((error as Error).name)) throw busy();
        if (inFiles) throw error;
      }
    }
    databases[0] = openCopy(copy);
    return 'indexeddb';
  },

  /** En repli : IndexedDB répond-il encore ? */
  async check(): Promise<void> {
    await store('readonly', (files) => files.count());
  },

  openBytes(bytes: Uint8Array): number {
    const db = new sqlite3.oo1.DB();
    try {
      load(db, bytes);
      db.exec('SELECT 1 FROM sqlite_schema'); // SQLite ne regarde les octets qu'à la première lecture
    } catch (error) {
      db.close();
      throw error;
    }
    return databases.push(db) - 1;
  },

  all(index: number, sql: string, params?: Params): Row[] {
    return prepared(index, sql, (statement) => {
      bind(statement, params);
      const names = statement.columnCount ? statement.getColumnNames() : [];
      const rows: Row[] = [];
      while (statement.step()) rows.push(Object.fromEntries(names.map((name, i) => [name, read(statement, i)])));
      return rows;
    });
  },

  run(index: number, sql: string, params?: Params): RunResult {
    return prepared(index, sql, (statement, db) => {
      bind(statement, params);
      while (statement.step());
      return { changes: Number(db.changes()), lastId: Number(sqlite3.capi.sqlite3_last_insert_rowid(db)) };
    });
  },

  batch(index: number, sql: string, rows: readonly Params[]): { changes: number } {
    return prepared(index, sql, (statement, db) => {
      let changes = 0;
      for (const params of rows) {
        bind(statement, params);
        while (statement.step());
        changes += Number(db.changes());
        statement.reset(true);
      }
      return { changes };
    });
  },

  script(index: number, sql: string): void {
    databases[index]!.exec(sql);
  },

  close(index: number): void {
    databases[index]!.close();
  },

  // Étape 2, export et import (D7). OPFS : `exportFile(FILE)` et `importDb(FILE, octets)`, base fermée, sur ce que rend
  // installOpfsSAHPoolVfs. Repli : `sqlite3_js_db_export`, et `load` puis `save`.
};

export type Operations = typeof operations;

onmessage = async ({ data: { id, name, args } }: MessageEvent<{ id: number; name: keyof Operations; args: never[] }>) => {
  try {
    postMessage({ id, result: await answer(name, args) });
  } catch (error) {
    postMessage({ id, error: readable(error as Error) });
  }
};

async function answer(name: keyof Operations, args: never[]): Promise<unknown> {
  try {
    return await (operations[name] as (...args: never[]) => unknown)(...args);
  } finally {
    if (changed) await save(); // même après une erreur : un script qui échoue a pu valider ses premières lignes
  }
}

function prepared<T>(index: number, sql: string, job: (statement: PreparedStatement, db: Database) => T): T {
  const db = databases[index]!;
  const statement = db.prepare(sql);
  try {
    return job(statement, db);
  } finally {
    statement.finalize();
  }
}

/** Comme node:sqlite, un nombre part toujours en réel : sinon « ? / 2 » vaudrait 1,5 dans les tests et 1 dans l'appli. */
function bind(statement: PreparedStatement, params: Params = []): void {
  params.forEach((value, i) => {
    if (typeof value === 'number') sqlite3.capi.sqlite3_bind_double(statement.pointer!, i + 1, value);
    else statement.bind(i + 1, value);
  });
}

function read(statement: PreparedStatement, i: number): SqlValue {
  const value = statement.get(i) as SqlValue | bigint;
  if (typeof value === 'bigint') throw new RangeError(`Value is too large to be represented as a JavaScript number: ${value}`);
  return value;
}

/** Une seule fenêtre à la fois. Le verrou vit avec le worker : arrêté ou tué, il le rend. */
function lock(): Promise<void> {
  return new Promise((resolve, reject) => {
    navigator.locks
      .request('kcalculator', { ifAvailable: true }, (lock) => {
        if (!lock) throw busy();
        resolve();
        return new Promise(() => undefined);
      })
      .catch(reject);
  });
}

const busy = () => Object.assign(new Error('Base tenue par une autre fenêtre.'), { name: 'Busy' });

/** OPFS a-t-il déjà servi ? */
async function hasFolder(): Promise<boolean> {
  try {
    await (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER);
    return true;
  } catch {
    return false;
  }
}

async function openFile(): Promise<Database> {
  // Sans `preserveOnInitFailure`, un échec ici effacerait les fichiers, donc la base.
  const pool = await sqlite3.installOpfsSAHPoolVfs({ directory: FOLDER, preserveOnInitFailure: true });
  // Tuée pendant la création des fichiers, au premier lancement, l'appli n'en retrouve qu'un ou deux : il en faut deux pour écrire.
  await pool.reserveMinimumCapacity(6);
  return new pool.OpfsSAHPoolDb(FILE);
}

function openCopy(copy?: Uint8Array): Database {
  const db = new sqlite3.oo1.DB();
  if (copy) load(db, copy);
  saved = copy;
  sqlite3.capi.sqlite3_commit_hook(db, () => ((changed = true), 0), 0);
  return db;
}

/** Recopie la base en mémoire. Si IndexedDB refuse, la mémoire revient à la copie d'avant : une écriture refusée n'a rien écrit. */
async function save(): Promise<void> {
  const db = databases[0]!;
  changed = false;
  const copy = sqlite3.capi.sqlite3_js_db_export(db);
  try {
    await store('readwrite', (files) => files.put(copy, 'base'));
    saved = copy;
  } catch (error) {
    load(db, saved ?? new Uint8Array());
    throw error;
  }
}

/** Remplace le contenu d'une base en mémoire. */
function load(db: Database, bytes: Uint8Array): void {
  const { capi, wasm } = sqlite3;
  const flags = capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE;
  db.checkRc(capi.sqlite3_deserialize(db, 'main', wasm.allocFromTypedArray(bytes), bytes.length, bytes.length, flags));
}

/** Une opération sur IndexedDB. Rien ne reste ouvert : iOS coupe les connexions d'une appli en arrière-plan. */
async function store<T>(mode: IDBTransactionMode, job: (files: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const opening = indexedDB.open('kcalculator', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore('files');
  await new Promise((resolve, reject) => {
    opening.onsuccess = resolve;
    opening.onerror = () => reject(opening.error);
  });
  try {
    const transaction = opening.result.transaction('files', mode, { durability: 'strict' });
    const request = job(transaction.objectStore('files'));
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
    return request.result;
  } finally {
    opening.result.close();
  }
}

/** « SQLITE_CONSTRAINT_UNIQUE: sqlite3 result code 2067: UNIQUE constraint failed… » : le code d'un côté, la phrase de l'autre. */
function readable({ name, message }: Error) {
  const [, code = name, text = message] = message.match(/^(SQLITE_\w+): sqlite3 result code \d+: (.*)$/s) ?? [];
  return { code, message: text };
}
