import { useEffect, useState } from 'react';
import type { Db } from '../db/db.ts';
import { clearState, writeState } from '../db/state.ts';
import { showError } from './errors.ts';
import { useLayer } from './layer.ts';
import { currentDb } from './live.ts';
import { reopen, useNav, type Layer } from './nav.ts';

/** Une saisie interrompue se retrouve à la réouverture (D4) : chaque brouillon garde aussi la pile d'écrans à rouvrir. */
export type DraftKey = `draft.${string}`;

interface Draft {
  value: unknown;
  layers: readonly Layer[];
  day: string;
  leftOn: string;
}

/** Brouillons retrouvés au lancement, ou écrits depuis. */
const kept = new Map<string, unknown>();
/** À écrire : un brouillon, ou null pour l'effacer. Une écriture à la fois ; la dernière valeur l'emporte. */
const waiting = new Map<string, Draft | null>();
let writing = false;

export const draftOf = (key: DraftKey): unknown => kept.get(key);

export function saveDraft(key: DraftKey, value: unknown): void {
  const { layers, day, today } = useNav.getState();
  kept.set(key, value);
  waiting.set(key, { value, layers: layers.filter(canReopen), day, leftOn: today });
  void flush();
}

export function clearDraft(key: DraftKey): void {
  if (!kept.delete(key)) return;
  waiting.set(key, null);
  void flush();
}

/** Un écran a planté : son brouillon en est peut-être la cause, et le ferait replanter à chaque ouverture. */
export function forgetDrafts(): void {
  for (const key of [...kept.keys()]) clearDraft(key as DraftKey);
}

// Une feuille ouverte a changé de réglage : l'entrée vient de naître (J5). Les brouillons la retiennent.
useNav.subscribe(({ layers }, before) => {
  if (layers.length && layers !== before.layers && layers.length === before.layers.length)
    for (const [key, value] of [...kept]) saveDraft(key as DraftKey, value);
});

async function flush() {
  if (writing) return;
  writing = true;
  try {
    for (const [key, draft] of waiting) {
      waiting.delete(key);
      await (draft ? writeState(currentDb(), key, draft) : clearState(currentDb(), key));
    }
  } catch (error) {
    showError(error);
  } finally {
    writing = false;
  }
}

/** Un menu, une confirmation, un calendrier tiennent leurs actions en mémoire : ils ne se rouvrent pas. */
const canReopen = (layer: Layer) => layer.kind === 'screen' || ['add', 'portion', 'correction'].includes(layer.sheet.name);

/** Retirés à la revue du 25 décembre 2026 : une saisie laissée là rouvrirait un écran vide à chaque lancement. */
const GONE = ['workout', 'badges', 'bodyPhotos'];
const isGone = (layer: Layer) => GONE.includes(layer.kind === 'screen' ? layer.screen.name : layer.sheet.name);

/** Au lancement, avant le premier affichage. */
export async function restoreDrafts(db: Db): Promise<void> {
  kept.clear();
  const rows = await db.all<{ key: string; value: string }>("SELECT key, value FROM app_state WHERE key LIKE 'draft.%'");
  const drafts = rows.flatMap(({ key, value }) => {
    const draft = JSON.parse(value) as Draft;
    kept.set(key, draft.value);
    if (!draft.layers.some(isGone)) return [draft];
    clearDraft(key as DraftKey);
    return [];
  });
  // Une fiche en cours par-dessus une recherche en cours : la pile la plus haute contient l'autre.
  const [deepest] = drafts.sort((a, b) => b.layers.length - a.layers.length);
  if (deepest) reopen(deepest.layers, deepest.day, deepest.leftOn);
}

/**
 * Comme useState, pour la saisie d'un écran ou d'une feuille : gardée à chaque frappe, effacée quand l'écran se ferme,
 * retrouvée, écran rouvert, si l'appli a été interrompue. `initial` : la valeur d'un écran où rien n'est encore saisi.
 */
export function useDraft<T>(key: DraftKey, initial: T): [T, (value: T) => void] {
  const { id, leaving } = useLayer();
  const [value, setValue] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : initial));
  const isOpen = () => useNav.getState().layers.some((layer) => layer.id === id);
  // Dès la fermeture : à la fin de sa sortie, le même écran est peut-être déjà rouvert, avec un nouveau brouillon.
  useEffect(() => {
    if (leaving) return;
    return () => {
      if (!isOpen()) clearDraft(key);
    };
  }, [id, key, leaving]);
  const change = (next: T) => {
    setValue(next);
    // Fermé, le champ quitté range son texte après coup. Et une feuille qui ne se rouvre pas ne garde rien : son brouillon,
    // que plus personne n'effacerait, rouvrirait l'écran du dessous à chaque lancement.
    const layer = useNav.getState().layers.find((layer) => layer.id === id);
    if (!layer || !canReopen(layer)) return;
    if (JSON.stringify(next) === JSON.stringify(initial)) clearDraft(key);
    else saveDraft(key, next);
  };
  return [value, change];
}
