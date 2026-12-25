import type { ReactNode } from 'react';
import { pastelStyle, type Pastel } from '../../kit/index.ts';
import styles from './Filters.module.css';

/** Un choix parmi d'autres qui s'ajoutent : allumé, il prend son pastel, cerné. */
export function Toggle({ tone, on, onPress, children }: { tone: Pastel; on: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <button type="button" className={styles.choice} style={pastelStyle(tone)} aria-pressed={on} onClick={onPress}>
      {children}
    </button>
  );
}
