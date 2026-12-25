import { useId, type ReactNode } from 'react';
import type { Block } from '../../core/gauge.ts';
import styles from './Blocks.module.css';
import { cx } from './cx.ts';
import { toneClass, type Tone } from './Gauge.tsx';
import { Hatch } from './Hatch.tsx';

/** Les mesures de la jauge, à l'identique des maquettes (partie 6, Composants). */
const [WIDTH, HEIGHT] = [326, 194];
const [CX, CY, OUTER, INNER] = [163, 153, 150, 113];
const [FROM, TO, GAP, CORNER] = [195, -15, 2.6, 7];

const point = (radius: number, degrees: number) => {
  const angle = (degrees * Math.PI) / 180;
  return `${(CX + radius * Math.cos(angle)).toFixed(2)} ${(CY - radius * Math.sin(angle)).toFixed(2)}`;
};

/** Un bloc de l'arc. `inset` : rentré d'autant de tous les côtés. Ses coins s'arrondissent par un trait de même couleur. */
function blockPath(i: number, count: number, inset: number): string {
  const step = (FROM - TO) / count;
  const edge = CORNER / 2 + inset;
  const [outer, inner] = [OUTER - edge, INNER + edge];
  const [turnOut, turnIn] = [(edge / OUTER) * 57.3, (edge / INNER) * 57.3];
  const start = FROM - i * step - GAP / 2;
  const end = FROM - (i + 1) * step + GAP / 2;
  return [
    `M${point(outer, start - turnOut)}A${outer} ${outer} 0 0 1 ${point(outer, end + turnOut)}`,
    `L${point(inner, end + turnIn)}A${inner} ${inner} 0 0 0 ${point(inner, start - turnIn)}Z`,
  ].join('');
}

interface ArcProps {
  blocks: readonly Block[];
  /** Au centre de l'arc : le grand chiffre et ce qui l'entoure. */
  children: ReactNode;
}

/** La jauge à blocs. Muette pour VoiceOver : le grand chiffre et la légende disent tout. */
export function BlockArc({ blocks, children }: ArcProps) {
  const id = useId();
  return (
    <div className={styles.arc}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" data-blocks={blocks.join(' ')}>
        {blocks.includes('over') && <Hatch id={id} />}
        {blocks.map((block, i) => {
          const path = (inset: number) => blockPath(i, blocks.length, inset);
          if (block === 'over') return <path key={i} d={path(0)} style={{ fill: `url(#${id})`, stroke: `url(#${id})` }} />;
          if (block !== 'empty') return <path key={i} className={styles[block]} d={path(0)} />;
          return (
            <g key={i}>
              <path className={styles.edge} d={path(0)} />
              <path className={styles.empty} d={path(1.7)} />
            </g>
          );
        })}
      </svg>
      <div className={styles.center}>{children}</div>
    </div>
  );
}

/** Les mêmes blocs, à plat : le bandeau réduit. */
export function BlockBand({ blocks }: { blocks: readonly Block[] }) {
  return (
    <span className={styles.band} aria-hidden="true">
      {blocks.map((block, i) => (
        <span key={i} className={styles[block]} />
      ))}
    </span>
  );
}

/** Le carré de couleur d'une légende. */
export function Swatch({ block }: { block: Block }) {
  return <span className={cx(styles.swatch, styles[block])} aria-hidden="true" />;
}

/** Une macro en mode réduit : un filet. `ratio` comme Gauge ; null : rien à viser, il reste vide. */
export function Line({ ratio, tone }: { ratio: number | null; tone: Tone }) {
  const over = ratio !== null && ratio > 1;
  const width = 100 * (over ? 1 / ratio : Math.max(ratio ?? 0, 0));
  return (
    <span className={cx(styles.line, toneClass(tone), over && styles.over)} style={{ display: 'block' }} aria-hidden="true">
      <span style={{ width: `calc((100% + ${over ? 0 : 4}px) * ${width / 100})` }} />
    </span>
  );
}
