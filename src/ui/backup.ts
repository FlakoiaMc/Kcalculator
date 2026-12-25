import { create } from 'zustand';
import { dayOf } from '../core/day.ts';
import { fmt, plural } from '../core/format.ts';
import {
  BackupError, backupName, describe, inspect, looksLikeSqlite, replaceAll, summary, withoutWal, type Refusal,
} from '../db/backup.ts';
import type { Db } from '../db/db.ts';
import { openSchema } from '../db/migrate.ts';
import { clearState, readState, writeState } from '../db/state.ts';
import type { WebDatabase } from '../db/web.ts';
import { database } from './database.ts';
import { showError } from './errors.ts';
import { startFoods } from './foods.ts';
import { startCupboards } from './library.ts';
import { refresh } from './live.ts';
import { goTab, openSheet } from './nav.ts';
import { resumePending } from './resume.ts';
import { toast } from './toast.ts';

/** Les gestes de la section Sauvegarde : exporter (D6), importer (D7). */

export const LAST_EXPORT = 'export.last';
/** La date que porte le fichier en cours de partage. À l'import, elle devient celle du dernier export. */
const THIS_EXPORT = 'export.current';

interface BackupState {
  busy: boolean;
  /** Pourquoi le dernier fichier choisi n'a pas été importé. */
  refusal?: string | undefined;
  /** Un export déjà lu, qu'iOS a refusé de partager : trop de temps avait passé depuis le toucher. */
  unshared?: File | undefined;
}

export const useBackup = create<BackupState>()(() => ({ busy: false }));

/** La section se ferme : ses messages ne l'attendent pas. */
export const forgetBackup = () => useBackup.setState({ refusal: undefined, unshared: undefined });

/** Un geste à la fois. Une erreur imprévue montre le panneau. */
async function once(job: () => Promise<void>): Promise<void> {
  if (useBackup.getState().busy) return;
  useBackup.setState({ busy: true, refusal: undefined });
  try {
    await job();
  } catch (error) {
    showError(error);
  } finally {
    useBackup.setState({ busy: false });
  }
}

// ------------------------------------------------------------------ Exporter

export const exportBackup = (): Promise<void> =>
  once(async () => {
    const { db } = database();
    const today = dayOf(new Date());
    await writeState(db, THIS_EXPORT, today); // avant la lecture : le fichier porte sa propre date
    const file = new File([await database().exportBytes()], backupName(today), { type: 'application/octet-stream' });
    await clearState(db, THIS_EXPORT);
    const outcome = await share(file);
    useBackup.setState({ unshared: outcome === 'late' ? file : undefined });
    if (outcome === 'done') await exported();
  });

/** Une fois le partage fait, pas avant : tuée pendant qu'il est ouvert, l'appli ne croit pas à une sauvegarde. */
async function exported() {
  await writeState(database().db, LAST_EXPORT, dayOf(new Date()));
  refresh();
}

/** « Partager le fichier » : un nouveau geste, et rien à lire avant. Un second refus télécharge. */
export const shareAgain = (): Promise<void> =>
  once(async () => {
    const file = useBackup.getState().unshared!;
    const outcome = await share(file);
    if (outcome === 'cancelled') return;
    if (outcome === 'late') download(file);
    useBackup.setState({ unshared: undefined });
    await exported();
  });

async function share(file: File): Promise<'done' | 'cancelled' | 'late'> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'done';
    } catch (error) {
      const { name } = error as Error;
      if (name === 'AbortError') return 'cancelled';
      if (name === 'NotAllowedError') return 'late';
    }
  }
  download(file);
  return 'done';
}

function download(file: File) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000); // le navigateur le lit après le clic
}

// ------------------------------------------------------------------ Importer

const REFUSALS: Record<Refusal, string> = {
  foreign: "Ce fichier n'est pas une sauvegarde KCalculator. Rien n'a changé.",
  damaged: "Ce fichier n'est pas une sauvegarde KCalculator. Rien n'a changé.",
  newer: "Cette sauvegarde vient d'une version plus récente de KCalculator. Rien n'a changé.",
};

/** Contrôle le fichier, puis demande : rien ne change avant « Remplacer ». */
export const openBackup = (file: File): Promise<void> =>
  importing(async () => {
    const bytes = withoutWal(await read(file));
    const incoming = await withCandidate(database(), bytes, (candidate) => inspect(candidate, database().db));
    openSheet({
      name: 'confirm',
      title: 'Importer cette sauvegarde\u00a0?',
      text: describe(incoming, await summary(database().db)),
      action: 'Remplacer',
      run: () => void replace(bytes),
    });
  });

/** Le fichier se rouvre ici : une feuille fermée sans répondre ne laisse aucune base ouverte derrière elle. */
const replace = (bytes: Uint8Array) =>
  importing(async () => {
    const { entries } = await withCandidate(database(), bytes, async (candidate) => {
      const incoming = await inspect(candidate, database().db);
      await dateExport(candidate);
      await replaceAll(database().db, candidate);
      return incoming;
    });
    // Ciqual à la version de l'appli (A7), et l'index de recherche. Les analyses reprises s'en servent.
    void startFoods(database()).then(resumePending);
    await startCupboards();
    refresh();
    goTab('home');
    announce(entries);
  });

const announce = (entries: number) => toast(`${fmt(entries)} ${plural(entries, 'entrée')} ${plural(entries, 'importée')}`);

async function dateExport(candidate: Db): Promise<void> {
  const day = await readState<string>(candidate, THIS_EXPORT);
  if (!day) return;
  await writeState(candidate, LAST_EXPORT, day);
  await clearState(candidate, THIS_EXPORT);
}

/**
 * La base a disparu : importe dans une base encore sans schéma, avant que l'appli s'affiche. Tout ou rien.
 * Rend la phrase à montrer si le fichier est refusé.
 */
export async function importIntoEmpty(database: WebDatabase, file: File): Promise<string | undefined> {
  try {
    const bytes = withoutWal(await read(file));
    const { entries } = await withCandidate(database, bytes, async (candidate) => {
      const model = await database.openBytes(new Uint8Array());
      try {
        await openSchema(model);
        const incoming = await inspect(candidate, model);
        await dateExport(candidate);
        await openSchema(database.db, { fill: (tx) => replaceAll(tx, candidate) });
        return incoming;
      } finally {
        await model.close();
      }
    });
    announce(entries);
  } catch (error) {
    if (!(error instanceof BackupError)) throw error;
    return REFUSALS[error.reason];
  }
}

const importing = (job: () => Promise<void>) =>
  once(async () => {
    try {
      await job();
    } catch (error) {
      if (!(error instanceof BackupError)) throw error;
      useBackup.setState({ refusal: REFUSALS[error.reason] });
    }
  });

async function read(file: File): Promise<Uint8Array> {
  if (!looksLikeSqlite(new Uint8Array(await file.slice(0, 16).arrayBuffer()))) throw new BackupError('foreign');
  return new Uint8Array(await file.arrayBuffer());
}

async function withCandidate<T>(from: WebDatabase, bytes: Uint8Array, job: (candidate: Db) => Promise<T>): Promise<T> {
  const candidate = await from
    .openBytes(bytes)
    .catch((error: Error & { code?: string }) => {
      throw /^SQLITE_(NOTADB|CORRUPT)/.test(error.code ?? '') ? new BackupError('damaged', error) : error;
    });
  try {
    return await job(candidate);
  } finally {
    await candidate.close();
  }
}
