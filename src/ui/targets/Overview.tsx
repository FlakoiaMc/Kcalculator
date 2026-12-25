import type { ReactNode } from 'react';
import { fmt, fmtGrams } from '../../core/format.ts';
import { shares } from '../../core/shares.ts';
import type { Nutrient } from '../../core/types.ts';
import { cx, Icon, MacroIcons, MACROS, type Macro } from '../kit/index.ts';
import styles from './Overview.module.css';

interface OverviewProps {
  /** null : pas encore connu, « ? ». */
  kcal: number | null;
  macros: Record<Macro, number | null>;
  /** « kcal par jour ». */
  unit?: string;
  /** À la place des grammes : « 192 g · 39 % ». */
  texts?: Record<Macro, string>;
  /** huge : la tête d'un écran ; large : une carte ; small : parmi d'autres. */
  size?: 'huge' | 'large' | 'small';
  /** En face du nombre. */
  aside?: ReactNode;
}

/** Quatre nombres d'un coup d'œil : les calories en grand, la barre tricolore, les grammes. Que du texte : un bouton peut le contenir. */
export function Overview({ kcal, macros, unit = 'kcal par jour', texts, size = 'large', aside }: OverviewProps) {
  return (
    <span className={cx(styles.overview, styles[size])}>
      <span className={styles.top}>
        <span className={styles.figure}>
          <span className={styles.number}>{kcal === null ? '?' : fmt(kcal)}</span>
          <span className={styles.unit}> {unit}</span>
        </span>
        {aside}
      </span>
      <MacroSplit macros={macros} />
      <span className={cx(styles.grams, texts && styles.dense)}>
        <MacroIcons
          texts={texts ?? { protein: fmtGrams(macros.protein), carbs: fmtGrams(macros.carbs), fat: fmtGrams(macros.fat) }}
        />
      </span>
    </span>
  );
}

/** La barre tricolore : la part de chaque macro dans les calories. Muette pour VoiceOver : les grammes la suivent. */
export function MacroSplit({ macros }: { macros: Record<Macro, number | null> }) {
  const parts = shares(macros);
  return (
    <span className={styles.split} aria-hidden="true">
      {MACROS.map(({ key }) => (
        <span key={key} data-part={key} style={{ flexGrow: parts[key], background: `var(--${key})` }} />
      ))}
    </span>
  );
}

/** Le pictogramme d'un champ, dans un rond à sa couleur. */
export function Glyph({ of }: { of: Nutrient }) {
  return (
    <span className={cx(styles.glyph, styles[`${of}Glyph`])} data-decor>
      <Icon name={of === 'kcal' ? 'flame' : of} size={18} />
    </span>
  );
}
