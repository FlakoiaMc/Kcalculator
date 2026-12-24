import type { ReactNode } from 'react';
import { fmt } from '../../core/format.ts';
import styles from './Macros.module.css';

export type Macro = 'protein' | 'carbs' | 'fat';

/** Toujours dans cet ordre, toujours ces couleurs (partie 6). La couleur ne va jamais sans la lettre ou le nom. */
export const MACROS = [
  { key: 'protein', label: 'Protéines', letter: 'P' },
  { key: 'carbs', label: 'Glucides', letter: 'G' },
  { key: 'fat', label: 'Lipides', letter: 'L' },
] as const;

export function MacroDot({ macro }: { macro: Macro }) {
  return <span className={`${styles.dot} ${styles[macro]}`} aria-hidden="true" />;
}

/** « ● P 18  ● G 54  ● L 11 », en grammes ; inconnu : « ? ». Pour une carte ou une ligne. */
export function MacroDots(values: Record<Macro, number | null>) {
  return (
    <span className={styles.dots}>
      {MACROS.map(({ key, letter }) => (
        <span key={key}>
          <MacroDot macro={key} />
          {letter} {values[key] === null ? '?' : fmt(values[key])}
        </span>
      ))}
    </span>
  );
}

interface MacroBarProps {
  macro: Macro;
  /** Déjà en mots : « 122 g », « au moins 18 / 140 g ». */
  children: ReactNode;
  /** Mangé ÷ cible ; null : pas de cible, pas de barre. */
  ratio: number | null;
}

/** Un nutriment : nom, nombre, barre. Trois côte à côte dans MacroRow. */
export function MacroBar({ macro, children, ratio }: MacroBarProps) {
  return (
    <div>
      <div className={styles.name}>
        {ratio === null && <MacroDot macro={macro} />}
        {MACROS.find(({ key }) => key === macro)!.label}
      </div>
      <div className={styles.amount}>{children}</div>
      {ratio !== null && (
        <div className={styles.track} aria-hidden="true">
          <div className={styles[macro]} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
        </div>
      )}
    </div>
  );
}

/** Trois colonnes ; deux ou une quand le texte grandit. */
export function MacroRow({ children }: { children: ReactNode }) {
  return <div className={styles.macros}>{children}</div>;
}
