import type { Db, RawDb } from './db.ts';
import { serialize } from './serialize.ts';
import type { Operations } from './worker.ts';

/** Fichiers OPFS, ou base en mémoire recopiée dans IndexedDB quand OPFS manque. */
export type StorageKind = 'opfs' | 'indexeddb';

export interface WebDatabase {
  db: Db;
  storage: StorageKind;
  /** Base provisoire en mémoire : ciqual.sqlite, import (D7). Ferme-la après usage. */
  openBytes(bytes: Uint8Array): Promise<Db>;
  /** La base entière, telle qu'un fichier la porterait (D6). */
  exportBytes(): Promise<Uint8Array<ArrayBuffer>>;
}

/** Une autre fenêtre tient la base. */
export class AlreadyOpenError extends Error {
  constructor() {
    super('KCalculator est déjà ouverte ailleurs.');
  }
}

/** Où la base est née : elle y reste. Les essais y écrivent 'indexeddb' pour forcer le repli. */
const PLACE = 'kcal.storage';
/** Temps laissé à une page qui se ferme pour rendre la base, en ms. */
const PATIENCE = 2000;
/** Muet au-delà, en ms, le stockage est perdu. Une grosse écriture en cours au retour au premier plan dure bien moins. */
const SILENCE = 15_000;

interface Options {
  storage?: StorageKind;
  /** Appelée au retour au premier plan si le stockage refuse ou se tait : iOS le coupe parfois, jusqu'au rechargement. */
  onLost?: () => void;
}

export async function openWeb({ storage, onLost }: Options = {}): Promise<WebDatabase> {
  const place = storage ?? (localStorage.getItem(PLACE) as StorageKind | null) ?? undefined;
  const giveUp = performance.now() + PATIENCE;
  for (;;) {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const call = connect(worker);
    try {
      const kind = await call('open', place);
      localStorage.setItem(PLACE, kind);
      const db = database(worker, call, 0);
      if (onLost) {
        let silence: ReturnType<typeof setTimeout> | undefined;
        document.addEventListener('visibilitychange', () => {
          clearTimeout(silence);
          if (document.visibilityState !== 'visible') return;
          silence = setTimeout(onLost, SILENCE);
          // La lecture attend la fin d'une transaction en cours, où SQLite ne relirait pas le fichier.
          const answer = kind === 'opfs' ? db.get('PRAGMA user_version') : call('check');
          answer.then(() => clearTimeout(silence), onLost);
        });
      }
      return {
        db,
        storage: kind,
        openBytes: async (bytes) => database(worker, call, await call('openBytes', bytes)),
        // Dans une transaction, pour passer après celles en cours.
        exportBytes: () => db.tx(() => call('exportBytes')),
      };
    } catch (error) {
      worker.terminate(); // il rend le verrou et les fichiers
      if ((error as { code?: string }).code !== 'Busy') throw error;
      if (performance.now() > giveUp) throw new AlreadyOpenError();
      await new Promise((retry) => setTimeout(retry, 100));
    }
  }
}

function database(worker: Worker, call: Call, index: number): Db {
  return serialize({
    all: (sql, params) => call('all', index, sql, params),
    run: (sql, params) => call('run', index, sql, params),
    batch: (sql, rows) => call('batch', index, sql, rows),
    script: (sql) => call('script', index, sql),
    close: async () => {
      await call('close', index);
      if (index === 0) worker.terminate();
    },
  } satisfies RawDb);
}

type Call = <K extends keyof Operations>(
  name: K,
  ...args: Parameters<Operations[K]>
) => Promise<Awaited<ReturnType<Operations[K]>>>;

/** Un appel, une réponse : le numéro du message fait le lien. */
function connect(worker: Worker): Call {
  const waiting = new Map<number, { resolve: (result: never) => void; reject: (error: Error) => void }>();
  let last = 0;
  worker.onmessage = ({ data: { id, result, error } }) => {
    const { resolve, reject } = waiting.get(id)!;
    waiting.delete(id);
    if (error) reject(Object.assign(new Error(error.message), { code: error.code }));
    else resolve(result as never);
  };
  worker.onerror = () => {
    for (const { reject } of waiting.values()) reject(new Error("Le moteur de la base ne s'est pas chargé."));
  };
  return (name, ...args) =>
    new Promise((resolve, reject) => {
      waiting.set(++last, { resolve, reject });
      worker.postMessage({ id: last, name, args });
    });
}
