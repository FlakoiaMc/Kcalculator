import { ACTIVITIES, metOf, PACE, type Activity } from '../../core/activities.ts';
import { netKcal } from '../../core/budget.ts';
import type { Workout } from '../../db/workouts.ts';
import { findSports } from '../estimate/sports.ts';

/** Une séance en cours de saisie (S6). */
export interface Session {
  /** null : une séance dont l'activité n'est plus dans la table. */
  activity: Activity | null;
  name: string;
  minutes: number;
  /** Minutes par km ; ne sert qu'à la course. */
  pace: number;
  /** Les calories se tapent, au choix. */
  byHand: boolean;
  typed: number | null;
  /** La séance qu'on modifie. */
  saved?: Workout;
}

export const DURATION = { min: 1, max: 1440, usual: 60 };

/** `minutes` : la dernière durée de cette activité. */
export function startSession(activity: Activity, minutes: number | undefined): Session {
  const { label: name } = activity;
  return { activity, name, minutes: minutes ?? DURATION.usual, pace: PACE.usual, byHand: false, typed: null };
}

/** L'allure ne se garde pas : elle se relit dans le MET de la course. */
const paceOf = ({ activity_id, met }: Workout) => (activity_id === 'run' && met ? 51 / (met - 1.5) : PACE.usual);

export function fromWorkout(saved: Workout): Session {
  const { activity_id, name, minutes, net_kcal } = saved;
  const byHand = activity_id === null;
  return {
    activity: ACTIVITIES.find(({ id, label }) => (byHand ? label === name : id === activity_id)) ?? null,
    name,
    minutes: minutes ?? DURATION.usual,
    pace: paceOf(saved),
    byHand,
    typed: byHand ? net_kcal : null,
    saved,
  };
}

/** Rien d'autre que la durée n'a changé : la séance garde ses calories figées, au prorata. */
function frozen({ activity, pace, saved }: Session): Workout | null {
  const same = saved?.met && saved.minutes && saved.activity_id === activity?.id && pace === paceOf(saved);
  return same ? saved : null;
}

/** Les calories calculées ; null : sans corps renseigné, elles se tapent. */
export function sessionKcal(session: Session, bmr: number | null): number | null {
  const { activity, minutes, pace } = session;
  const before = frozen(session);
  if (before) return before.net_kcal * (minutes / before.minutes!);
  return activity && bmr !== null ? netKcal(bmr, minutes, metOf(activity.id, pace)) : null;
}

/** Ce qui s'écrit, sauf le jour et l'heure ; null : calories encore inconnues. */
export function toWorkout(session: Session, bmr: number | null): Omit<Workout, 'id' | 'day' | 'time'> | null {
  const { activity, name, minutes, pace, byHand, typed } = session;
  const computed = byHand ? null : sessionKcal(session, bmr);
  if (computed !== null) {
    const met = frozen(session)?.met ?? metOf(activity!.id, pace);
    return { activity_id: activity!.id, name, minutes, met, net_kcal: computed };
  }
  return typed === null ? null : { activity_id: null, name, minutes, met: null, net_kcal: typed };
}

/** Toutes les activités, ou celles que la recherche trouve ; les dernières notées d'abord. */
export function sportsShown(query: string, recentIds: readonly string[]): { recent: Activity[]; others: Activity[] } {
  const found = query.trim() ? findSports(query) : ACTIVITIES;
  return {
    recent: recentIds.flatMap((id) => found.find((activity) => activity.id === id) ?? []),
    others: found.filter(({ id }) => !recentIds.includes(id)),
  };
}
