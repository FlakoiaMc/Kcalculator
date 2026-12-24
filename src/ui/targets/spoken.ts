import { fmt, plural } from '../../core/format.ts';
import type { Target } from '../../core/types.ts';
import { MACROS } from '../kit/Macros.tsx';

/** Une cible pour VoiceOver : « Cibles, 1 961 kilocalories, protéines 140 grammes… ». */
export const spokenTarget = (name: string, target: Target): string =>
  [
    `${name}, ${fmt(target.kcal)} ${plural(target.kcal, 'kilocalorie')}`,
    ...MACROS.map(({ key, label }) => `${label.toLowerCase()} ${fmt(target[key])} ${plural(target[key], 'gramme')}`),
  ].join(', ');
