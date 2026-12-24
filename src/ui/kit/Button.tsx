import type { ReactNode } from 'react';
import { cx } from './cx.ts';
import { Icon, type IconName } from './Icon.tsx';
import styles from './Button.module.css';

interface ButtonProps {
  /** Un seul bouton principal par écran : c'est lui, l'orange. */
  tone?: 'primary' | 'secondary' | 'quiet';
  icon?: IconName;
  /** Toute la largeur. */
  wide?: boolean;
  disabled?: boolean;
  /** Nom lu par VoiceOver s'il doit en dire plus que le texte. */
  label?: string;
  onPress: () => void;
  children: ReactNode;
}

export function Button({ tone = 'secondary', icon, wide, disabled, label, onPress, children }: ButtonProps) {
  return (
    <button
      type="button"
      className={cx(styles.button, styles[tone], wide && styles.wide)}
      disabled={disabled}
      aria-label={label}
      onClick={onPress}
    >
      {icon && <Icon name={icon} size="1.2rem" />}
      <span>{children}</span>
    </button>
  );
}

interface IconButtonProps {
  /** Toujours : c'est tout ce que VoiceOver en dira. */
  label: string;
  icon: IconName;
  /** plain : l'icône seule. fill : sur un rond gris. */
  tone?: 'plain' | 'fill';
  disabled?: boolean;
  onPress: () => void;
}

export function IconButton({ label, icon, tone = 'plain', disabled, onPress }: IconButtonProps) {
  return (
    <button
      type="button"
      className={cx(styles.icon, styles[tone])}
      disabled={disabled}
      aria-label={label}
      onClick={onPress}
    >
      <Icon name={icon} size={22} />
    </button>
  );
}

/** Le + de l'accueil : posé en bas à droite, sur la ligne des onglets. */
export function FloatingButton({ label, icon = 'plus', onPress }: { label: string; icon?: IconName; onPress: () => void }) {
  return (
    <button type="button" className={styles.floating} aria-label={label} onClick={onPress}>
      <Icon name={icon} size={28} />
    </button>
  );
}
