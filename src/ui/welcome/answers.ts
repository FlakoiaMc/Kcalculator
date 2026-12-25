import { create } from 'zustand';
import { dayOf } from '../../core/day.ts';
import type { Body, Week } from '../../core/estimate.ts';
import { goalWeight, lastWeighing, readBody, readWeek } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { write } from '../live.ts';
import { goTab, push, useNav, type Layer } from '../nav.ts';
import { isFirstLaunch, markWelcomed } from './first.ts';
import { keepBody, type Answers } from './plan.ts';

/**
 * Où en est le parcours (D4). Pas un brouillon de drafts.ts : au premier lancement, la base installe ses aliments pendant
 * plusieurs secondes, et une appli fermée entre-temps perdrait les réponses en attente. Effacé à la fin.
 */
const DRAFT = 'kcal.welcome.draft';

/** Chaque question est une couche de la pile, pour le geste retour : les réponses vivent donc hors d'elles, ensemble. */
interface Welcome {
  /** Ce que la base savait déjà. */
  known: { body: Body; week: Week; kg: number | null; goalKg: number | null } | null;
  /** Ce qui vient d'être répondu, et rien d'autre : le reste n'a pas à s'écrire. */
  given: Answers;
}
export const useWelcome = create<Welcome>()(() => ({ known: null, given: {} }));

const isWelcome = (layer: Layer) => layer.kind === 'screen' && layer.screen.name === 'welcome';
export const isOpen = () => useNav.getState().layers.some(isWelcome);

let stop = () => {};

/** Au lancement : ouvre le parcours, ou le rouvre à la question où il a été interrompu. `still` : l'appli qui le demande est toujours là. */
export async function startWelcome(db: Db, still: () => boolean): Promise<void> {
  if (!(await isFirstLaunch(db))) return localStorage.removeItem(DRAFT);
  const today = dayOf(new Date());
  const known = {
    body: await readBody(db),
    week: await readWeek(db),
    kg: (await lastWeighing(db, today))?.kg ?? null,
    goalKg: await goalWeight(db),
  };
  if (!still()) return;
  const { step, given } = JSON.parse(localStorage.getItem(DRAFT) ?? '{"step":0,"given":{}}') as { step: number; given: Answers };
  useWelcome.setState({ known, given });
  for (let next = 0; next <= step; next++) push({ name: 'welcome', step: next });
  stop();
  // Quitté par le geste retour, il est passé aussi : ce qui est répondu se garde, et il ne revient pas.
  stop = useNav.subscribe(() => {
    if (isOpen()) return;
    settle();
    const { given } = useWelcome.getState();
    if (Object.keys(given).length) write((tx) => keepBody(tx, given, dayOf(new Date()))).catch(() => {}); // déjà affiché
  });
}

function settle() {
  stop();
  markWelcomed();
  localStorage.removeItem(DRAFT);
}

/** Tout est écrit : les questions se ferment ensemble, sur l'accueil. */
export function endWelcome(): void {
  settle();
  goTab('home');
}

export function answer(part: Partial<Answers>): void {
  if (!isOpen()) return; // le champ quitté par la fermeture range son texte après coup
  useWelcome.setState(({ given }) => ({ given: { ...given, ...part } }));
  keepDraft();
}

/** À chaque réponse et à chaque question. */
export function keepDraft(): void {
  const step = useNav.getState().layers.filter(isWelcome).length - 1;
  localStorage.setItem(DRAFT, JSON.stringify({ step, given: useWelcome.getState().given }));
}
