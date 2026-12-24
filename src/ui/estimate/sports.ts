import { ACTIVITIES, type Activity } from '../../core/activities.ts';
import { fold } from '../../core/search.ts';

/** Les mots de tous les jours que la table ne porte pas. */
const OTHER_NAMES: Record<string, string> = { run: 'courir footing jogging' };
const INDEX = ACTIVITIES.map((activity) => ({
  activity,
  label: fold(activity.label),
  text: fold(`${activity.label} ${activity.category} ${OTHER_NAMES[activity.id] ?? ''}`),
}));

/** Les sports dont chaque mot tapé commence un mot (C12), ceux dont le nom commence ainsi d'abord. */
export function findSports(query: string, except: readonly string[] = []): Activity[] {
  const typed = fold(query).trim();
  if (!typed) return [];
  const words = typed.split(/\s+/);
  const starts = (text: string, word: string) => text.split(/[^\p{L}\p{N}]+/u).some((part) => part.startsWith(word));
  return INDEX.filter(({ activity, text }) => !except.includes(activity.id) && words.every((word) => starts(text, word)))
    .sort((a, b) => Number(b.label.startsWith(typed)) - Number(a.label.startsWith(typed)))
    .map(({ activity }) => activity);
}
