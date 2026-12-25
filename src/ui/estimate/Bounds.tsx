import { fmt } from '../../core/format.ts';
import styles from './Estimate.module.css';

export type Range = { min: number; max: number };
export const inRange = (x: number, { min, max }: Range) => x >= min && x <= max;

/** Une valeur hors bornes compte comme manquante, et ses bornes se disent dessous. */
export function Bounds({ value, limits, unit }: { value: number | null | ''; limits: Range; unit: string }) {
  if (typeof value !== 'number' || inRange(value, limits)) return null;
  return (
    <li className={styles.bounds}>
      Entre {fmt(limits.min)} et {fmt(limits.max)}
      {'\u00a0'}
      {unit}.
    </li>
  );
}
