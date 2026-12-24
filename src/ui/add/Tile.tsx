import { cx, Icon, type IconName } from '../kit/index.ts';
import styles from './Add.module.css';

export interface TileProps {
  icon: IconName;
  /** La façon de noter la plus courte : une seule est foncée. */
  dark?: boolean;
  disabled?: boolean;
  /** Reste choisie : « Décrire » change le champ. */
  pressed?: boolean;
  onPress: () => void;
  children: string;
}

/** Une façon de noter : son icône dans un rond, son nom dessous. */
export function Tile({ icon, dark, disabled, pressed, onPress, children }: TileProps) {
  return (
    <button type="button" className={cx(styles.tile, dark && styles.dark)} disabled={disabled} aria-pressed={pressed} onClick={onPress}>
      <span className={styles.round} data-decor>
        <Icon name={icon} size={26} />
      </span>
      <span>{children}</span>
    </button>
  );
}
