import { roundTo } from './numbers.ts';
import { bmi } from './progress.ts';

/** Où un IMC se lit : l'échelle, et le repère de l'OMS pour un adulte (S24). */
export const BMI_SCALE = { min: 15, max: 35 } as const;
export const BMI_RANGE = { min: 18.5, max: 25 } as const;

/** De 0 à 1 le long de l'échelle ; hors d'elle, au bord. */
export const onScale = (value: number): number =>
  Math.min(Math.max((value - BMI_SCALE.min) / (BMI_SCALE.max - BMI_SCALE.min), 0), 1);

export interface BmiPlace {
  /** Au dixième, comme il s'affiche. */
  bmi: number;
  /** De 0 à 1 le long de l'échelle. */
  at: number;
  /** Ce que le repère fait en kilos pour cette taille, arrondi vers son intérieur. */
  from: number;
  to: number;
  /** Kilos au-dessus du repère, ou en dessous s'il est négatif ; 0 : dedans. */
  gap: number;
}

/** L'IMC situé (S24). Il se juge tel qu'il s'affiche : « 25 » ne dit jamais « 0,1 kg au-dessus ». */
export function bmiPlace(kg: number, cm: number): BmiPlace {
  const exact = bmi(kg, cm);
  const shown = roundTo(exact, 1);
  // Les centimètres d'abord : en mètres, 25 × 1,4² ferait 48,99999. Le milliardième, pour une taille à virgule.
  const weigh = (index: number) => (index * cm * cm) / 10_000;
  const from = Math.ceil(weigh(BMI_RANGE.min) - 1e-9);
  const to = Math.floor(weigh(BMI_RANGE.max) + 1e-9);
  const gap = shown > BMI_RANGE.max ? kg - to : shown < BMI_RANGE.min ? kg - from : 0;
  return { bmi: shown, at: onScale(exact), from, to, gap: roundTo(gap, 1) };
}

const lean = (kg: number, fat: number) => kg * (1 - fat / 100);

/** La masse maigre, au dixième : ce que pèse tout le reste que la graisse (S25). `fat` en %. */
export const leanMass = (kg: number, fat: number): number => roundTo(lean(kg, fat), 1);

/** Ce que pèserait ce corps à `goal` % de masse grasse, à masse maigre égale (S25). */
export const kgAtFat = (kg: number, fat: number, goal: number): number => roundTo(lean(kg, fat) / (1 - goal / 100), 1);
