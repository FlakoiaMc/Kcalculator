import { cx, Icon, type IconName } from '../kit/index.ts';
import styles from './Add.module.css';

export interface TileProps {
  icon: IconName;
  /** La façon de noter la plus courte : une seule est foncée, et deux fois plus large. */
  dark?: boolean;
  disabled?: boolean;
  onPress: () => void;
  children: string;
}

/** Une façon de noter : son icône dans un rond, son nom dessous. */
export function Tile({ icon, dark, disabled, onPress, children }: TileProps) {
  return (
    <button type="button" className={cx(styles.tile, dark && styles.dark)} disabled={disabled} onClick={onPress}>
      <span className={styles.round} data-decor>
        <Icon name={icon} size={26} />
      </span>
      <span>{children}</span>
    </button>
  );
}
