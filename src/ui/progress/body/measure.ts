import { kgAtFat } from '../../../core/bodyGoal.ts';
import { fmt, plural, signed } from '../../../core/format.ts';
import type { Measure, Weighing } from '../../../core/trends.ts';
import type { BodyGoal } from '../../../db/body.ts';
import { fmtKg } from '../words.ts';

const NBSP = '\u00a0';
export const fmtFat = (x: number) => `${fmt(x, 1)}${NBSP}%`;

/** Les mots de chaque mesure : « Corps » et Pesées parlent des deux de la même façon (S25). */
interface Words {
  name: string;
  unit: string;
  curve: string;
  goal: string;
  /** Ce que dit VoiceOver du bouton qui la choisit. */
  choose: string;
  /** Jamais mesurée. */
  none: string;
  /** Ce qu'il faut pour une courbe : rien encore, une seule mesure, trop peu sur la période. */
  empty: string;
  one: string;
  few: string;
  text: (value: number) => string;
  /** Un écart ; null : inconnu. */
  change: (by: number | null) => string;
}

export const MEASURES: Record<Measure, Words> = {
  kg: {
    ...{ name: 'Poids', unit: 'kg', curve: 'Courbe de poids', goal: 'Poids visé', choose: 'Choisir un poids visé' },
    none: 'Pas encore de pesée',
    empty: 'La courbe se trace dès deux pesées.',
    one: 'Encore une pesée pour tracer la courbe.',
    few: 'Moins de deux pesées sur cette période.',
    text: fmtKg,
    change: (by) => `${by === null ? '?' : signed(by, 1)}${NBSP}kg`,
  },
  body_fat: {
    ...{ name: 'Masse grasse', unit: '%', curve: 'Courbe de masse grasse', goal: 'Masse grasse visée', choose: 'Choisir une masse grasse visée' },
    none: 'Pas encore mesurée',
    empty: 'La courbe se trace dès deux mesures. Ta masse grasse se note avec ton poids.',
    one: 'Encore une mesure pour tracer la courbe.',
    few: 'Moins de deux mesures sur cette période.',
    text: fmtFat,
    change: (by) => (by === null ? `?${NBSP}points` : `${signed(by, 1)}${NBSP}${plural(Math.abs(by), 'point')}`),
  },
};

/** Le choix entre les deux : une vue de « Corps », ou l'objectif. */
export const BOTH = [
  { value: 'kg', label: MEASURES.kg.name },
  { value: 'body_fat', label: MEASURES.body_fat.name },
] as const;

/** La vue sur laquelle « Corps » s'ouvre. */
export const opensOn = (goal: BodyGoal): Measure => (goal[goal.measure] === null ? 'kg' : goal.measure);

/** « Visé : 76 kg » : l'objectif choisi, dans la vue `shown`. null : rien de visé. */
export function aimText(goal: BodyGoal, shown: Measure): string | null {
  const value = goal[goal.measure];
  if (value === null) return null;
  const text = `Visé : ${MEASURES[goal.measure].text(value)}`;
  return goal.measure === 'body_fat' && shown === 'kg' ? `${text} de masse grasse` : text;
}

/** Ce qu'une masse grasse visée fait en poids (S25). null : pas de but, ou jamais mesurée. */
export function worthText(list: readonly Weighing[], goal: number | null): string | null {
  const last = list.findLast(({ body_fat }) => body_fat != null);
  return last && goal !== null ? `soit ${fmtKg(kgAtFat(last.kg, last.body_fat!, goal))} si ton muscle ne bouge pas` : null;
}

/** Un écart avec le repère de l'IMC (S24) : des kilos, sans adjectif. */
export function gapText(gap: number): string {
  return gap ? `${fmtKg(Math.abs(gap))} ${gap > 0 ? 'au-dessus' : 'en dessous'}` : 'Dans le repère';
}
