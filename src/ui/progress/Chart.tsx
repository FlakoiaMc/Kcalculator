import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { fmt } from '../../core/format.ts';
import { cx } from '../kit/cx.ts';
import type { Scale } from './scale.ts';
import styles from './Progress.module.css';

interface ChartProps {
  scale: Scale;
  /** Sous l'axe : deux, à gauche et à droite ; davantage, un par barre. */
  marks: readonly string[];
  /** Le doigt posé sur le dessin, de 0 (à gauche) à 1 ; null : posé ailleurs, la bulle s'en va. */
  onPoint: (x: number | null) => void;
  /** Au-dessus du point touché, `x` en %. */
  bubble?: { x: number; content: ReactNode } | false | undefined;
  /** Sous le dessin plutôt qu'au-dessus, quand ce qui le précède doit rester lisible. */
  below?: boolean;
  /** Le dessin, en pourcentages : il suit la largeur sans déformer ni traits ni points. */
  children: ReactNode;
  /** Le même contenu en mots, pour VoiceOver. */
  table: { caption: string; head: readonly string[]; rows: readonly (readonly string[])[] };
}

/** La hauteur d'une valeur, en % depuis le haut. */
export const yOf = (value: number, { min, max }: Scale): number => (100 * (max - value)) / (max - min);

/** Le cadre des deux dessins : filets, échelle, dates. Muet pour VoiceOver, qui lit le tableau. */
export function Chart({ scale, marks, onPoint, bubble, below, children, table }: ChartProps) {
  const plot = useRef<HTMLDivElement>(null);
  const [leave] = useState(() => ({ run: onPoint }));
  leave.run = onPoint;
  useEffect(() => {
    const close = (event: Event) => {
      if (!plot.current!.contains(event.target as Node)) leave.run(null);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, []);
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
        <div ref={plot} className={styles.plot} onPointerDown={point} onPointerMove={point}>
          <svg className={styles.drawing}>
            {scale.ticks.map((tick) => (
              <line key={tick} className={styles.grid} x1="0" x2="100%" y1={`${yOf(tick, scale)}%`} y2={`${yOf(tick, scale)}%`} />
            ))}
          </svg>
          {children}
          {bubble && (
            // Décalée d'autant qu'elle est à droite : elle ne sort jamais du dessin.
            <div className={cx(styles.bubble, below && styles.below)} style={{ left: `${bubble.x}%`, translate: `-${bubble.x}% 0` }}>
              {bubble.content}
            </div>
          )}
        </div>
        <div className={cx(styles.marks, marks.length > 2 && styles.each)}>
          {marks.map((mark, i) => (
            <span key={i}>{mark}</span>
          ))}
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
