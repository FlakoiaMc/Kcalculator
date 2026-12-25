import { flushSync } from 'react-dom';
import { create } from 'zustand';
import { dayOf } from '../core/day.ts';
import type { GoalId } from '../core/activities.ts';
import type { Proposal } from '../db/setups.ts';
import type { IconName } from './kit/Icon.tsx';
import { ignoreDoubleTap, watchTaps } from './kit/press.ts';

/**
 * La pile d'écrans (partie 6). L'adresse ne change jamais : chaque écran ou feuille ajoute une page à l'histoire,
 * pour que le geste retour d'iOS le retire.
 */
export type Tab = 'home' | 'progress' | 'settings';

export type Screen =
  | { name: 'entry'; entryId: number; lineId?: number }
  /** `barcode` : la fiche créée garde ce code (P7). `lineId` : corrigée depuis une ligne, qui la relira (P6). */
  | { name: 'food'; foodId?: number; seedName?: string; barcode?: string; lineId?: number }
  /** Comme la feuille d'ajout : `entryId` à compléter, `replaceLineId` dont on change l'aliment. */
  | { name: 'scanner'; entryId?: number; replaceLineId?: number }
  /** Étiquette à lire (I15). `barcode` : le produit scanné, à créer ou à corriger. */
  | { name: 'label'; entryId?: number; replaceLineId?: number; barcode?: string }
  /** `proposed` : les nombres de l'estimation, à ajuster (C18). */
  | { name: 'targets'; proposed?: Proposal }
  | { name: 'setups' }
  /** Les pesées, à ajouter, corriger ou retirer. */
  | { name: 'weights' }
  | { name: 'badges' }
  | { name: 'bodyPhotos' }
  /** Le parcours du premier lancement, qu'on peut passer. Une couche par question : le geste retour en remonte une. */
  | { name: 'welcome'; step: number }
  | { name: 'recipe'; recipeId: number; lineId?: number }
  /**
   * `goal` : l'objectif choisi dans Setups. `forNew` : « Utiliser » crée un setup (C9).
   * `fresh` : repart du setup actif et de la dernière pesée, sans la saisie laissée par « Fermer » (C22).
   */
  | { name: 'estimate'; goal?: GoalId; forNew?: boolean; fresh?: boolean }
  | { name: 'sources' };

export interface MenuAction {
  label: string;
  icon: IconName;
  run: () => void;
}

export type Sheet =
  /**
   * `entryId` : l'entrée à compléter. Dès qu'elle naît, rappelle openSheet avec elle : la feuille la retient (J5).
   * `replaceLineId` : la ligne dont on change l'aliment (J13).
   */
  | { name: 'add'; entryId?: number; replaceLineId?: number; recipeId?: number }
  /** D'où vient le score du jour. */
  | { name: 'score'; day: string }
  /** « Copier vers… » (J22). `title` : ce qui se copie. */
  | { name: 'copy'; entryIds: readonly number[]; title: string }
  /** Une recette, à la portion ou au poids servi (R2, R3). */
  | { name: 'portion'; recipeId: number; entryId?: number }
  | { name: 'menu'; title: string; actions: readonly MenuAction[] }
  | { name: 'confirm'; title: string; text?: string; action: string; run: () => void }
  /** Corriger une entrée d'une phrase (I14). */
  | { name: 'correction'; entryId: number }
  /** Une séance (S6). `workoutId` : celle à modifier. */
  | { name: 'workout'; day: string; workoutId?: number }
  | { name: 'calendar'; day: string; pick: (day: string) => void };

export type Layer = { id: number } & ({ kind: 'screen'; screen: Screen } | { kind: 'sheet'; sheet: Sheet });

interface NavState {
  tab: Tab;
  /** Jour affiché sur l'accueil. */
  day: string;
  today: string;
  /** Ce qui couvre l'onglet, du dessous au dessus. */
  layers: readonly Layer[];
  /** Le dernier changement vient du geste retour : iOS l'a déjà animé. */
  instant: boolean;
}

const now = () => dayOf(new Date());

export const useNav = create<NavState>()(() => ({ tab: 'home', day: now(), today: now(), layers: [], instant: false }));

let nextId = 1;

function show(layers: readonly Layer[], tab = useNav.getState().tab) {
  useNav.setState({ layers, tab, today: now(), instant: false });
  queueMicrotask(followHistory);
}

const keyOf = (screen: Screen) =>
  [
    screen.name,
    'entryId' in screen && screen.entryId,
    'foodId' in screen && screen.foodId,
    'recipeId' in screen && screen.recipeId,
    'step' in screen && screen.step,
  ].join();

/** Pousse un écran, ou met à jour celui du dessus si c'est le même : un double toucher ne l'ouvre qu'une fois. */
export function push(screen: Screen): void {
  const { layers } = useNav.getState();
  const top = layers.at(-1);
  const same = top?.kind === 'screen' && keyOf(top.screen) === keyOf(screen);
  open(same ? { ...top, screen } : { id: nextId++, kind: 'screen', screen }, same);
}

export function openSheet(sheet: Sheet): void {
  const top = useNav.getState().layers.at(-1);
  const same = top?.kind === 'sheet' && top.sheet.name === sheet.name;
  open(same ? { ...top, sheet } : { id: nextId++, kind: 'sheet', sheet }, same);
}

/** Tout de suite, dans le geste : c'est la condition d'iOS pour ouvrir le clavier. */
function open(layer: Layer, replaceTop: boolean) {
  const { layers } = useNav.getState();
  flushSync(() => show([...(replaceTop ? layers.slice(0, -1) : layers), layer]));
}

export function back(): void {
  show(useNav.getState().layers.slice(0, -1));
}

/** Ferme la feuille la plus haute et ce qui la couvre. Un double toucher ne traverse pas la feuille qui s'en va (J15). */
export function closeSheet(): void {
  ignoreDoubleTap();
  const { layers } = useNav.getState();
  const index = layers.findLastIndex((layer) => layer.kind === 'sheet');
  if (index >= 0) show(layers.slice(0, index));
}

export function goTab(tab: Tab): void {
  show([], tab);
}

export function setDay(day: string): void {
  useNav.setState({ day, today: now() });
}

/** D4 : rouvre la pile d'une saisie interrompue, laissée le jour `leftOn`. */
export function reopen(layers: readonly Layer[], day: string, leftOn: string): void {
  const sameDay = leftOn === now();
  show((sameDay ? layers : layers.map(forNewDay)).map((layer) => ({ ...layer, id: nextId++ })));
  if (sameDay) setDay(day);
}

// ------------------------------------------------------- Histoire du navigateur

let page: Window | undefined;
/** Un `history.go` répond plus tard. D'ici là, on ne lui demande rien d'autre. */
let travelsUntil = 0;

const depthOf = (state: unknown) => (state as { depth?: number } | null)?.depth ?? 0;

/** La pile commande, l'histoire suit : fermer puis pousser dans le même geste ne lui demande rien. */
function followHistory() {
  if (!page || performance.now() < travelsUntil) return;
  const wanted = useNav.getState().layers.length;
  const depth = depthOf(page.history.state);
  if (depth > wanted) {
    travelsUntil = performance.now() + 1000;
    page.history.go(wanted - depth);
  }
  for (let next = depth + 1; next <= wanted; next++) page.history.pushState({ depth: next }, '');
}

function onPopState({ state }: PopStateEvent) {
  const ours = performance.now() < travelsUntil;
  travelsUntil = 0;
  const { layers } = useNav.getState();
  const depth = depthOf(state);
  if (!ours && depth < layers.length) useNav.setState({ layers: layers.slice(0, depth), today: now(), instant: true });
  followHistory();
}

/** À appeler une fois au lancement. Rend de quoi tout débrancher. */
export function startNav(target: Window): () => void {
  page = target;
  travelsUntil = 0;
  let seen = now();
  useNav.setState({ day: seen, today: seen });

  // D5 : au retour au premier plan, un nouveau jour ramène à aujourd'hui.
  const onVisible = () => {
    const today = now();
    if (target.document.visibilityState !== 'visible' || today === seen) return;
    seen = today;
    useNav.setState(({ layers }) => ({ day: today, today, layers: layers.map(forNewDay) }));
  };
  const taps = new AbortController();
  watchTaps(target, taps.signal);
  target.addEventListener('popstate', onPopState);
  target.document.addEventListener('visibilitychange', onVisible);
  return () => {
    page = undefined;
    taps.abort();
    target.removeEventListener('popstate', onPopState);
    target.document.removeEventListener('visibilitychange', onVisible);
  };
}

/** Ouverte depuis l'accueil, la feuille d'ajout restée là pendant la nuit ne complète plus l'entrée d'hier. */
function forNewDay(layer: Layer, index: number): Layer {
  const adding = index === 0 && layer.kind === 'sheet' && layer.sheet.name === 'add';
  return adding ? { ...layer, sheet: { name: 'add' } } : layer;
}
