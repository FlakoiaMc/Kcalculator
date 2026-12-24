import { useState } from 'react';
import { dayLong, dayTitle, daysBetween } from '../../core/day.ts';
import { Chart, Legend, yOf } from './Chart.tsx';
import { weightScale } from './scale.ts';
import { fmtKg, shortDay } from './words.ts';
import styles from './Progress.module.css';

export interface Weighing {
  day: string;
  kg: number;
}

/** Au-delà, les points se toucheraient : il ne reste que la courbe et le point choisi. */
const MAX_DOTS = 20;

/** La courbe du poids, dès deux pesées, avec le poids visé (S2). Un trait neutre : monter ou descendre ne se juge pas. */
export function WeightChart({ list, goal, today }: { list: readonly Weighing[]; goal: number | null; today: string }) {
  const [picked, pick] = useState<string>();
  const first = list[0]!;
  const last = list.at(-1)!;
  const shown = list.find(({ day }) => day === picked) ?? last;
  const scale = weightScale([...list.map(({ kg }) => kg), ...(goal === null ? [] : [goal])]);
  const length = daysBetween(first.day, last.day);
  const at = (day: string) => daysBetween(first.day, day) / length;
  const x = (day: string) => `${100 * at(day)}%`;
  const y = (kg: number) => `${yOf(kg, scale)}%`;

  const pickNearest = (point: number) => {
    const near = list.reduce((best, item) => (Math.abs(at(item.day) - point) < Math.abs(at(best.day) - point) ? item : best));
    pick(near.day);
  };
  return (
    <>
      <p className={styles.reading} aria-hidden="true">
        {dayTitle(shown.day, today)}
        {' : '}
        <strong>{fmtKg(shown.kg)}</strong>
      </p>
      <Chart
        scale={scale}
        ends={[shortDay(first.day, today), shortDay(last.day, today)]}
        onPoint={pickNearest}
        table={{ caption: 'Poids', head: ['Jour', 'Poids'], rows: list.map(({ day, kg }) => [dayLong(day, today), fmtKg(kg)]) }}
      >
        {goal !== null && <line className={styles.goal} x1="0" x2="100%" y1={y(goal)} y2={y(goal)} />}
        <line className={styles.cursor} x1={x(shown.day)} x2={x(shown.day)} y1="0" y2="100%" />
        {list.slice(1).map((item, i) => (
          <line key={item.day} className={styles.curve} x1={x(list[i]!.day)} y1={y(list[i]!.kg)} x2={x(item.day)} y2={y(item.kg)} />
        ))}
        {list
          .filter((item) => item === shown || list.length <= MAX_DOTS)
          .map((item) => (
            <circle key={item.day} className={styles.dot} cx={x(item.day)} cy={y(item.kg)} r={item === shown ? 6 : 4} />
          ))}
      </Chart>
      {goal !== null && <Legend items={[{ mark: 'goal', text: `Poids visé : ${fmtKg(goal)}` }]} />}
    </>
  );
}
