import type { CSSProperties } from 'react';
import type { Cursor } from '../../core/diet.ts';
import { Panel } from '../kit/index.ts';
import styles from './Analysis.module.css';

const place = (at: number) => ({ '--at': at }) as CSSProperties;

/** Trois curseurs (S20) : un point plein pour la période, un creux pour celle d'avant. La phrase dit la mesure, « ? » sans rien à mesurer. */
export function CursorsCard({ list }: { list: readonly Cursor[] }) {
  return (
    <Panel className={styles.card!}>
      <ul className={styles.cursors}>
        {list.map(({ left, right, at, before, text }) => (
          <li key={left}>
            <span className={styles.end}>{left}</span>{' '}
            <span className={styles.end}>{right}</span>
            <span className={styles.track} aria-hidden="true">
              {before !== null && <span className={styles.past} style={place(before)} />}
              {at !== null && <span className={styles.here} style={place(at)} />}
            </span>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
