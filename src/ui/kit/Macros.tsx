import { fmt } from '../../core/format.ts';
import type { Macro } from '../../core/shares.ts';
import { Icon } from './Icon.tsx';
import styles from './Macros.module.css';

export type { Macro };

/** Toujours dans cet ordre, toujours ces couleurs (partie 6). La couleur ne va jamais sans la lettre ou le nom. */
export const MACROS = [
  { key: 'protein', label: 'Protéines', letter: 'P', feminine: true },
  { key: 'carbs', label: 'Glucides', letter: 'G', feminine: false },
  { key: 'fat', label: 'Lipides', letter: 'L', feminine: false },
] as const;

/** Les trois autres, dans l'ordre de l'accueil (J23). `decimals` : 4,2 g de sel n'est pas 4 g. */
export const MINORS = [
  { key: 'fiber', label: 'Fibres', decimals: 0 },
  { key: 'sugars', label: 'Sucres', decimals: 0 },
  { key: 'salt', label: 'Sel', decimals: 1 },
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

/** Trois pictogrammes et leurs grammes : la version des cartes de repas. `texts` : déjà en mots, « 18 g », « au moins 18 g ». */
export function MacroIcons({ texts }: { texts: Record<Macro, string> }) {
  return (
    <span className={styles.icons}>
      {MACROS.map(({ key, label }) => (
        <span key={key}>
          <span className={styles[`${key}Icon`]} data-decor>
            <Icon name={key} size="0.8824rem" />
          </span>
          <span className={styles.hidden}>{label} </span>
          {texts[key]}
        </span>
      ))}
    </span>
  );
}
