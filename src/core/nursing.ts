/** Allaiter (C25) : ce que le lait demande en plus chaque jour, selon l'âge de l'enfant. */
export interface Nursing {
  /** La naissance de l'enfant ; null : pas encore dite. */
  birth: string | null;
  /** Une partie des tétées est remplacée par du lait infantile. */
  mixed: boolean;
}

/**
 * Du premier au sixième mois, en kcal par jour : l'énergie du lait, moins les 170 que le corps prend dans ses réserves. FAO, OMS et UNU, 2004,
 * tableau 7.2. En moyenne, les 500 kcal de l'Anses et de l'Efsa.
 */
const FIRST_MONTHS = [440, 470, 490, 510, 530, 580];
/** Ensuite, l'enfant mange aussi autre chose (même source). */
const LATER = 460;

/** L'âge de l'enfant, en mois : au-delà, une date mal tapée. */
export const NURSING_AGE = { min: 0, max: 48 };

/** Mois révolus ce jour-là ; négatif : pas encore né. */
export function monthsOn(birth: string, today: string): number {
  const [year, month, day] = birth.split('-').map(Number) as [number, number, number];
  const [nowYear, nowMonth, nowDay] = today.split('-').map(Number) as [number, number, number];
  return (nowYear - year) * 12 + nowMonth - month - Number(nowDay < day);
}

/** null : l'âge de l'enfant manque, ou ne tient pas. Avec du lait infantile, la moitié, faute de mesure. */
export function nursingKcal({ birth, mixed }: Nursing, today: string): number | null {
  const months = birth === null ? -1 : monthsOn(birth, today);
  if (months < NURSING_AGE.min || months > NURSING_AGE.max) return null;
  return (FIRST_MONTHS[months] ?? LATER) / (mixed ? 2 : 1);
}
