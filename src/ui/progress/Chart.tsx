import type { PointerEvent, ReactNode } from 'react';
import { fmt } from '../../core/format.ts';
import type { Scale } from './scale.ts';
import styles from './Progress.module.css';

interface ChartProps {
  scale: Scale;
  /** Sous l'axe, à gauche et à droite. */
  ends: readonly [string, string];
  /** Le doigt posé sur le dessin, de 0 (à gauche) à 1. */
  onPoint: (x: number) => void;
  /** Le dessin, en pourcentages : il suit la largeur sans déformer ni traits ni points. */
  children: ReactNode;
  /** Le même contenu en mots, pour VoiceOver. */
  table: { caption: string; head: readonly string[]; rows: readonly (readonly string[])[] };
}

/** La hauteur d'une valeur, en % depuis le haut. */
export const yOf = (value: number, { min, max }: Scale): number => (100 * (max - value)) / (max - min);

/** Le cadre des deux dessins : filets, échelle, dates. Muet pour VoiceOver, qui lit le tableau. */
export function Chart({ scale, ends, onPoint, children, table }: ChartProps) {
  const point = ({ currentTarget, clientX }: PointerEvent) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    onPoint(Math.min(Math.max((clientX - left) / width, 0), 1));
  };
  return (
    <div className={styles.chart}>
      <div className={styles.frame} aria-hidden="true">
        <div className={styles.scale}>
          {/* Invisible : donne à la colonne la largeur du plus grand nombre. */}
          <span className={styles.widest}>{fmt(scale.ticks.at(-1)!)}</span>
          {scale.ticks.map((tick) => (
            <span key={tick} style={{ top: `${yOf(tick, scale)}%` }}>
              {fmt(tick)}
            </span>
          ))}
        </div>
        <div className={styles.plot} onPointerDown={point} onPointerMove={point}>
          <svg className={styles.drawing}>
            {scale.ticks.map((tick) => (
              <line key={tick} className={styles.grid} x1="0" x2="100%" y1={`${yOf(tick, scale)}%`} y2={`${yOf(tick, scale)}%`} />
            ))}
            {children}
          </svg>
        </div>
        <div className={styles.ends}>
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </div>
      </div>
      <table className={styles.spoken}>
        <caption>{table.caption}</caption>
        <thead>
          <tr>
            {table.head.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map(([first, ...rest]) => (
            <tr key={first}>
              <th scope="row">{first}</th>
              {rest.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Ce que montre le dessin, en mots, avec le trait ou la forme en face. */
export function Legend({ items }: { items: readonly { mark: 'eaten' | 'partial' | 'budget' | 'goal'; text: string }[] }) {
  return (
    <ul className={styles.legend}>
      {items.map(({ mark, text }) => (
        <li key={mark}>
          <span className={styles[`${mark}Key`]} aria-hidden="true" />
          {text}
        </li>
      ))}
    </ul>
  );
}
