import { create } from 'zustand';
import { dayOf } from '../core/day.ts';
import { fmt, plural } from '../core/format.ts';
import {
  BackupError, backupName, describe, inspect, looksLikeSqlite, replaceAll, summary, withoutWal, type Refusal,
} from '../db/backup.ts';
import type { Db } from '../db/db.ts';
import { clearState, readState, writeState } from '../db/state.ts';
import { database } from './database.ts';
import { showError } from './errors.ts';
import { startFoods } from './foods.ts';
import { refresh } from './live.ts';
import { goTab, openSheet } from './nav.ts';
import { toast } from './toast.ts';

/** Les gestes de la section Sauvegarde : exporter (D6), importer (D7). */

export const LAST_EXPORT = 'export.last';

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
    const before = await readState<string>(db, LAST_EXPORT);
    await writeState(db, LAST_EXPORT, today); // avant la lecture : le fichier porte sa propre date
    let done = false;
    try {
      const file = new File([await database().exportBytes()], backupName(today), { type: 'application/octet-stream' });
      const outcome = await share(file);
      done = outcome === 'done';
      useBackup.setState({ unshared: outcome === 'late' ? file : undefined });
    } finally {
      if (!done) await (before ? writeState(db, LAST_EXPORT, before) : clearState(db, LAST_EXPORT));
      refresh();
    }
  });

/** « Partager le fichier » : un nouveau geste, et rien à lire avant. Un second refus télécharge. */
export const shareAgain = (): Promise<void> =>
  once(async () => {
    const file = useBackup.getState().unshared!;
    const outcome = await share(file);
    if (outcome === 'cancelled') return;
    if (outcome === 'late') download(file);
    useBackup.setState({ unshared: undefined });
    await writeState(database().db, LAST_EXPORT, dayOf(new Date()));
    refresh();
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
    const incoming = await withCandidate(bytes, (candidate) => inspect(candidate, database().db));
    openSheet({
      name: 'confirm',
      title: 'Importer cette sauvegarde ?',
      text: describe(incoming, await summary(database().db)),
      action: 'Remplacer',
      run: () => void replace(bytes),
    });
  });

/** Le fichier se rouvre ici : une feuille fermée sans répondre ne laisse aucune base ouverte derrière elle. */
const replace = (bytes: Uint8Array) =>
  importing(async () => {
    const { entries } = await withCandidate(bytes, async (candidate) => {
      const incoming = await inspect(candidate, database().db);
      await replaceAll(database().db, candidate);
      return incoming;
    });
    void startFoods(database()); // Ciqual à la version de l'appli (A7), et l'index de recherche
    refresh();
    goTab('home');
    toast(`${fmt(entries)} ${plural(entries, 'entrée')} ${plural(entries, 'importée')}`);
  });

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

async function withCandidate<T>(bytes: Uint8Array, job: (candidate: Db) => Promise<T>): Promise<T> {
  const candidate = await database()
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
