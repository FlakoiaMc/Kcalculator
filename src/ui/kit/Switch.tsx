import { cx } from './cx.ts';
import { useEcho } from './Field.tsx';
import styles from './Switch.module.css';

interface SwitchProps {
  label: string;
  checked: boolean;
  /** Peut rendre la promesse de write() : un échec remet l'interrupteur. */
  onChange: (checked: boolean) => unknown;
  disabled?: boolean;
  /** Dans une rangée, qui a déjà ses marges. */
  inset?: boolean;
}

/** Un interrupteur sur toute la largeur : la phrase aussi se touche. */
export function Switch({ label, checked, onChange, disabled, inset }: SwitchProps) {
  const [shown, change] = useEcho(checked, onChange);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={shown}
      className={cx(styles.switch, inset && styles.inset)}
      disabled={disabled}
      onClick={() => change(!shown)}
    >
      <span className={styles.label}>{label}</span>
      <span className={styles.track} aria-hidden="true" />
    </button>
  );
}
