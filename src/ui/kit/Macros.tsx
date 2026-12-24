import type { ReactNode } from 'react';
import { fmt } from '../../core/format.ts';
import { Icon } from './Icon.tsx';
import styles from './Macros.module.css';

export type Macro = 'protein' | 'carbs' | 'fat';

/** Toujours dans cet ordre, toujours ces couleurs (partie 6). La couleur ne va jamais sans la lettre ou le nom. */
export const MACROS = [
  { key: 'protein', label: 'Protéines', letter: 'P', feminine: true },
  { key: 'carbs', label: 'Glucides', letter: 'G', feminine: false },
  { key: 'fat', label: 'Lipides', letter: 'L', feminine: false },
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

/** Trois pictogrammes et leurs grammes : la version des cartes de repas. `texts` : déjà en mots, « 18 g », « au moins 18 g ». */
export function MacroIcons({ texts }: { texts: Record<Macro, string> }) {
  return (
    <span className={styles.icons}>
      {MACROS.map(({ key, label }) => (
        <span key={key}>
          <span className={styles[`${key}Icon`]} data-decor>
            <Icon name={key} size="1.05rem" />
          </span>
          <span className={styles.hidden}>{label} </span>
          {texts[key]}
        </span>
      ))}
    </span>
  );
}
