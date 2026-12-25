import { cx, Icon, pastelStyle, type IconName, type Pastel } from '../kit/index.ts';
import styles from './Add.module.css';

export interface TileLook {
  tone: Pastel;
  /** La façon de noter la plus courte tient deux colonnes. */
  wide?: boolean;
}

interface TileProps extends TileLook {
  icon: IconName;
  disabled?: boolean;
  onPress: () => void;
  children: string;
}

/** Une façon de noter : son icône dans un rond blanc, son nom dessous, sur son pastel. */
export function Tile({ icon, tone, wide, disabled, onPress, children }: TileProps) {
  return (
    <button type="button" className={cx(styles.tile, wide && styles.wide)} style={pastelStyle(tone)} disabled={disabled} onClick={onPress}>
      <span className={styles.round} data-decor>
        <Icon name={icon} size={20} />
      </span>
      <span>{children}</span>
    </button>
  );
}
