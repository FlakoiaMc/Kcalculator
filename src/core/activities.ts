/** Les tables de doc/specs/reference/moteur/golden.json, sauf 19 MET repris du Compendium 2024 (S8) ; un test compare ligne à ligne. */

export type GoalId = 'cut-aggressive' | 'cut' | 'recomp-deficit' | 'recomp' | 'maintenance' | 'lean-bulk';

export interface Goal {
  id: GoalId;
  label: string;
  /** Écart à la dépense : −0,2 pour une sèche. */
  delta: number;
  proteinPerKg: number;
  fatPerKg: number;
}

/** Une ligne de la journée type, sans les loisirs, qui sont le reste jusqu'à 24 h. */
export interface DayLine {
  id: string;
  label: string;
  hours: number;
  met: number;
}

export interface Activity {
  id: string;
  label: string;
  category: string;
  /** null : la course, dont le MET dépend de l'allure. */
  met: number | null;
}

export const GOALS: readonly Goal[] = [
  { id: 'cut-aggressive', label: 'Sèche agressive', delta: -0.25, proteinPerKg: 2.4, fatPerKg: 0.9 },
  { id: 'cut', label: 'Sèche', delta: -0.2, proteinPerKg: 2.4, fatPerKg: 0.9 },
  { id: 'recomp-deficit', label: 'Recomp. -10%', delta: -0.1, proteinPerKg: 2, fatPerKg: 1.1 },
  { id: 'recomp', label: 'Recomposition', delta: -0.05, proteinPerKg: 2, fatPerKg: 1.1 },
  { id: 'maintenance', label: 'Maintien', delta: 0, proteinPerKg: 1.8, fatPerKg: 1.1 },
  { id: 'lean-bulk', label: 'Prise de muscle', delta: 0.1, proteinPerKg: 1.8, fatPerKg: 1.1 },
];
export const DAY_LINES: readonly DayLine[] = [
  { id: 'sleep', label: 'Sommeil', hours: 8, met: 1 },
  { id: 'personal', label: 'Toilette / habillage', hours: 1, met: 2.3 },
  { id: 'meals', label: 'Repas', hours: 1.5, met: 1.5 },
  { id: 'work', label: 'Travail bureau (assis)', hours: 8, met: 1.3 },
  { id: 'commute', label: 'Trajets voiture', hours: 1, met: 1.5 },
  { id: 'walk-day', label: 'Marche utile / déplacements', hours: 0.5, met: 3.8 },
  { id: 'domestic', label: 'Tâches domestiques', hours: 1, met: 2.5 },
];
export const ACTIVITIES: readonly Activity[] = [
  { id: 'run', label: 'Course à pied', category: 'Cardio', met: null },
  { id: 'walk-slow', label: 'Marche normale (5 km/h)', category: 'Cardio', met: 3.8 },
  { id: 'walk-brisk', label: 'Marche rapide (6 km/h)', category: 'Cardio', met: 4.8 },
  { id: 'walk-fast', label: 'Marche très rapide (7 km/h)', category: 'Cardio', met: 5.5 },
  { id: 'bike-leisure', label: 'Vélo loisir (<16 km/h)', category: 'Cardio', met: 4 },
  { id: 'bike-moderate', label: 'Vélo modéré (16-19 km/h)', category: 'Cardio', met: 6.8 },
  { id: 'bike-vigorous', label: 'Vélo soutenu (19-22 km/h)', category: 'Cardio', met: 8 },
  { id: 'bike-fast', label: 'Vélo rapide (22-26 km/h)', category: 'Cardio', met: 10 },
  { id: 'bike-racing', label: 'Vélo course (>26 km/h)', category: 'Cardio', met: 12 },
  { id: 'spinning', label: 'Spinning / vélo intérieur', category: 'Cardio', met: 9 },
  { id: 'elliptical', label: 'Vélo elliptique', category: 'Cardio', met: 5 },
  { id: 'rowing-moderate', label: 'Rameur modéré', category: 'Cardio', met: 7.5 },
  { id: 'rowing-vigorous', label: 'Rameur vigoureux', category: 'Cardio', met: 11 },
  { id: 'stairmaster', label: 'Stairmaster / escaliers', category: 'Cardio', met: 9 },
  { id: 'jump-rope', label: 'Corde à sauter', category: 'Cardio', met: 12.3 },
  { id: 'swim-light', label: 'Natation tranquille (>2:30/100m)', category: 'Natation', met: 5.8 },
  { id: 'swim-moderate', label: 'Natation modérée (2:00-2:30/100m)', category: 'Natation', met: 8 },
  { id: 'swim-vigorous', label: 'Natation soutenue (<2:00/100m)', category: 'Natation', met: 9.8 },
  { id: 'aquagym', label: 'Aquagym', category: 'Natation', met: 5.3 },
  { id: 'weights-light', label: 'Musculation légère', category: 'Force', met: 3.5 },
  { id: 'weights-moderate', label: 'Musculation modérée', category: 'Force', met: 5 },
  { id: 'weights-vigorous', label: 'Musculation vigoureuse', category: 'Force', met: 6 },
  { id: 'crossfit', label: 'CrossFit', category: 'Force', met: 8 },
  { id: 'powerlifting', label: 'Powerlifting / haltérophilie', category: 'Force', met: 6 },
  { id: 'circuit', label: 'Circuit training', category: 'Force', met: 7.5 },
  { id: 'hiit', label: 'HIIT', category: 'HIIT', met: 9 },
  { id: 'tabata', label: 'Tabata', category: 'HIIT', met: 11 },
  { id: 'functional', label: 'Training fonctionnel / burpees', category: 'HIIT', met: 7.5 },
  { id: 'boxing', label: 'Boxe (sparring)', category: 'Combat', met: 7.8 },
  { id: 'boxing-bag', label: 'Sac de frappe', category: 'Combat', met: 5.5 },
  { id: 'mma', label: 'MMA', category: 'Combat', met: 10.3 },
  { id: 'judo', label: 'Judo / Karaté / Taekwondo', category: 'Combat', met: 10.3 },
  { id: 'bjj', label: 'Jiu-jitsu brésilien', category: 'Combat', met: 7.3 },
  { id: 'tennis', label: 'Tennis', category: 'Raquette', met: 6.8 },
  { id: 'squash', label: 'Squash', category: 'Raquette', met: 7.3 },
  { id: 'padel', label: 'Padel', category: 'Raquette', met: 7.3 },
  { id: 'badminton', label: 'Badminton', category: 'Raquette', met: 5.5 },
  { id: 'pingpong', label: 'Tennis de table', category: 'Raquette', met: 4 },
  { id: 'football', label: 'Football', category: 'Collectif', met: 7 },
  { id: 'basketball', label: 'Basketball', category: 'Collectif', met: 7.5 },
  { id: 'volleyball', label: 'Volleyball', category: 'Collectif', met: 4 },
  { id: 'rugby', label: 'Rugby', category: 'Collectif', met: 8.3 },
  { id: 'handball', label: 'Handball', category: 'Collectif', met: 8 },
  { id: 'yoga', label: 'Yoga doux (hatha)', category: 'Doux', met: 2.5 },
  { id: 'yoga-power', label: 'Power yoga / vinyasa', category: 'Doux', met: 4 },
  { id: 'pilates', label: 'Pilates', category: 'Doux', met: 3 },
  { id: 'stretching', label: 'Stretching', category: 'Doux', met: 2.3 },
  { id: 'taichi', label: 'Tai Chi', category: 'Doux', met: 3 },
  { id: 'hiking', label: 'Randonnée plate', category: 'Outdoor', met: 6 },
  { id: 'hiking-hills', label: 'Randonnée vallonnée', category: 'Outdoor', met: 7.3 },
  { id: 'climbing', label: 'Escalade', category: 'Outdoor', met: 8 },
  { id: 'mtb', label: 'VTT', category: 'Outdoor', met: 8.5 },
  { id: 'trail', label: 'Trail running', category: 'Outdoor', met: 9.3 },
  { id: 'ski-alpine', label: 'Ski alpin', category: 'Outdoor', met: 6.3 },
  { id: 'ski-nordic', label: 'Ski de fond', category: 'Outdoor', met: 8.5 },
  { id: 'snowboard', label: 'Snowboard', category: 'Outdoor', met: 6.3 },
  { id: 'surfing', label: 'Surf', category: 'Outdoor', met: 3 },
  { id: 'aerobic', label: 'Aérobic', category: 'Danse', met: 7.3 },
  { id: 'step', label: 'Step', category: 'Danse', met: 7.5 },
  { id: 'zumba', label: 'Zumba', category: 'Danse', met: 6.5 },
  { id: 'dance-modern', label: 'Danse moderne', category: 'Danse', met: 5 },
];
export const LEISURE_MET = 1.4;
/** Marge courante d'une estimation (C19). */
export const MARGIN = 0.12;
/** Allure de la course, en minutes par km (C12). */
export const PACE = { min: 2.5, max: 15, usual: 6 };

/** `pace` : minutes par km, pour la course. */
export function metOf(id: string, pace: number = PACE.usual, table: readonly Activity[] = ACTIVITIES): number {
  const activity = table.find((a) => a.id === id);
  if (!activity) throw new Error(`Activité inconnue : ${id}`);
  return activity.met ?? Math.max(3, 0.85 * (60 / pace) + 1.5);
}
