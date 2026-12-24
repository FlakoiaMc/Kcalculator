import { fmt } from '../../core/format.ts';
import type { ScoreGap, ScorePart } from '../../core/score.ts';

const NBSP = '\u00a0';
const NAMES = { kcal: 'calories', protein: 'protéines' };

/** « Sans les fibres et le sel : des valeurs manquent. » ; vide si toutes les parts comptent. */
export function withoutText(parts: readonly ScorePart[]): string {
  const names = { kcal: 'les calories', protein: 'les protéines', fiber: 'les fibres', sugars: 'les sucres', salt: 'le sel' };
  const missing = parts.filter(({ unknown }) => unknown).map(({ key }) => names[key]);
  return missing.length ? `Sans ${missing.join(', ').replace(/, ([^,]+)$/, ' et $1')} : des valeurs manquent.` : '';
}

/** « 11 g sur 30 », « 120 g, repère 100 au plus ». */
export function partText({ key, amount, goal }: ScorePart): string {
  const eaten = `${fmt(amount, key === 'salt' ? 1 : 0)}${NBSP}${key === 'kcal' ? 'kcal' : 'g'}`;
  return key === 'sugars' || key === 'salt' ? `${eaten}, repère ${goal} au plus` : `${eaten} sur ${fmt(goal)}`;
}

/** Comment chaque part gagne ses points. */
export const RULES: Record<ScorePart['key'], string> = {
  kcal: 'Tous les points de 90 à 110\u00a0% du budget, aucun à 50\u00a0% ou à 150\u00a0%.',
  protein: 'Tous les points dès 90\u00a0% de ta cible.',
  fiber: 'Tous les points à 30\u00a0g.',
  sugars: "Tous les points jusqu'à 100\u00a0g, aucun à 200\u00a0g.",
  salt: "Tous les points jusqu'à 5\u00a0g, aucun à 10\u00a0g.",
};

/** Ce qui manque pour un score, une phrase par sujet. */
export function gapTexts(gaps: readonly ScoreGap[], pending: number): string[] {
  const values = gaps.flatMap((gap) => (gap in NAMES ? [NAMES[gap as keyof typeof NAMES]] : []));
  return [
    gaps.includes('entry') && 'Il se calcule dès ton premier repas.',
    gaps.includes('target') && 'Il manque tes cibles.',
    pending > 0 && `${pending} repas en attente.`,
    values.length > 0 && `Il manque des valeurs : ${values.join(', ')}.`,
  ].filter((text) => text !== false);
}
