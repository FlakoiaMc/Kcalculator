import { missingTo, type BadgeFamily, type BadgeView } from '../../core/badges.ts';
import { dayLong } from '../../core/day.ts';
import { fmt } from '../../core/format.ts';

const NBSP = '\u00a0';

/** Au singulier, au pluriel : le nom du jalon, puis ce qui se compte. */
const WORDS: Record<BadgeFamily, { name: [string, string]; unit: [string, string] }> = {
  streak: { name: ["jour d'affilée", "jours d'affilée"], unit: ['jour', 'jours'] },
  meals: { name: ['repas noté', 'repas notés'], unit: ['repas', 'repas'] },
  photos: { name: ['repas photographié', 'repas photographiés'], unit: ['repas', 'repas'] },
  budget: { name: ['jour dans le budget', 'jours dans le budget'], unit: ['jour', 'jours'] },
  weighings: { name: ['pesée', 'pesées'], unit: ['pesée', 'pesées'] },
  recipes: { name: ['recette', 'recettes'], unit: ['recette', 'recettes'] },
  water: { name: ["litre d'eau", "litres d'eau"], unit: ['litre', 'litres'] },
};
const counted = (n: number, [one, many]: readonly [string, string]) => `${fmt(n, 1)}${NBSP}${n < 2 ? one : many}`;

/** « 10 repas notés ». */
export const badgeName = ({ family, step }: BadgeView) => counted(step, WORDS[family].name);

/** « encore 3 jours ». */
export const missingText = (badge: BadgeView) => `encore ${counted(missingTo(badge), WORDS[badge.family].unit)}`;

/** Sous la médaille : « 24 décembre », ou « 12 sur 50 ». */
export function badgeState(badge: BadgeView, today: string): string {
  if (badge.day) return dayLong(badge.day, today).split(' ').slice(1).join(' ');
  return `${fmt(badge.step - missingTo(badge), 1)} sur ${badge.step}`;
}
