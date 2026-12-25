import type { ReactNode } from 'react';
import { cx } from './cx.ts';
import { Icon, type IconName } from './Icon.tsx';
import styles from './Button.module.css';

interface ButtonProps {
  /** Un seul bouton principal par écran : c'est lui, l'orange. `card` : blanc, posé sur le crème ou sur une couleur. */
  tone?: 'primary' | 'secondary' | 'card' | 'quiet';
  icon?: IconName;
  /** Toute la largeur. */
  wide?: boolean;
  /** Une pastille : 44 px sous le doigt, 32 à l'œil. */
  small?: boolean;
  disabled?: boolean;
  /** Nom lu par VoiceOver s'il doit en dire plus que le texte. */
  label?: string;
  onPress: () => void;
  children: ReactNode;
}

export function Button({ tone = 'secondary', icon, wide, small, disabled, label, onPress, children }: ButtonProps) {
  return (
    <button
      type="button"
      className={cx(styles.button, styles[tone], wide && styles.wide, small && styles.small)}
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
  /** plain : l'icône seule. fill : sur un rond crème. raised : sur un rond blanc, dans une piste ou une section. top : en tête d'un écran. */
  tone?: 'plain' | 'fill' | 'raised' | 'top';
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
      <Icon name={icon} size={tone === 'plain' || tone === 'top' ? 22 : 20} />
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
