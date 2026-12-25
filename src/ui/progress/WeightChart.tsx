import { useState } from 'react';
import { dayLong, dayTitle, daysBetween } from '../../core/day.ts';
import { Chart, yOf } from './Chart.tsx';
import { weightScale } from './scale.ts';
import { smoothPath, type Measure, type Reading } from '../../core/trends.ts';
import { MEASURES } from './body/measure.ts';
import { shortDay } from './words.ts';
import styles from './Progress.module.css';

interface WeightChartProps {
  measure: Measure;
  /** Deux au moins, la plus ancienne d'abord. */
  list: readonly Reading[];
  goal: number | null;
  today: string;
}

/** La courbe du poids, ou de la masse grasse, dès deux mesures, avec ce qui est visé (S2, S25). Un trait neutre : monter ou descendre ne se juge pas. */
export function WeightChart({ measure, list, goal, today }: WeightChartProps) {
  const { name, text, goal: goalName } = MEASURES[measure];
  const [picked, pick] = useState<string>();
  const first = list[0]!;
  const last = list.at(-1)!;
  const shown = list.find(({ day }) => day === picked);
  const scale = weightScale([...list.map(({ value }) => value), ...(goal === null ? [] : [goal])]);
  const length = daysBetween(first.day, last.day);
  const at = (day: string) => daysBetween(first.day, day) / length;
  const x = (day: string) => `${100 * at(day)}%`;
  const y = (value: number) => `${yOf(value, scale)}%`;
  const line = smoothPath(list.map(({ day, value }) => ({ x: 100 * at(day), y: yOf(value, scale) })));

  const pickNearest = (point: number | null) => {
    if (point === null) return pick(undefined);
    const near = list.reduce((best, item) => (Math.abs(at(item.day) - point) < Math.abs(at(best.day) - point) ? item : best));
    pick(near.day);
  };
  return (
    <>
      <Chart
        scale={scale}
        marks={[shortDay(first.day, today), shortDay(last.day, today)]}
        onPoint={pickNearest}
        bubble={
          shown && {
            x: 100 * at(shown.day),
            content: (
              <>
                <strong>{text(shown.value)}</strong>
                <span>{dayTitle(shown.day, today)}</span>
              </>
            ),
          }
        }
        table={{ caption: name, head: ['Jour', name], rows: list.map(({ day, value }) => [dayLong(day, today), text(value)]) }}
      >
        <svg className={styles.drawing} viewBox="0 0 100 100" preserveAspectRatio="none">
          <linearGradient id="weight-fade" x2="0" y2="1">
            <stop className={styles.fade} stopOpacity="0.16" />
            <stop className={styles.fade} offset="1" stopOpacity="0" />
          </linearGradient>
          <path fill="url(#weight-fade)" d={`${line} L100,100 L0,100 Z`} />
          <path className={styles.curve} d={line} />
        </svg>
        <svg className={styles.drawing}>
          {goal !== null && <line className={styles.goal} x1="0" x2="100%" y1={y(goal)} y2={y(goal)} />}
          {shown && <line className={styles.cursor} x1={x(shown.day)} x2={x(shown.day)} y1="0" y2="100%" />}
          {list
            .filter((item) => item === shown || item === last)
            .map((item) => (
              <circle key={item.day} className={styles.dot} cx={x(item.day)} cy={y(item.value)} r={item === shown ? 7 : 5} />
            ))}
        </svg>
      </Chart>
      {goal !== null && (
        <p className={styles.legend}>
          <span>
            <span className={styles.goalKey} aria-hidden="true" />
            {`${goalName} : ${text(goal)}`}
          </span>
        </p>
      )}
    </>
  );
}
