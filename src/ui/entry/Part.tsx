import { useId, type CSSProperties } from 'react';
import { fmt } from '../../core/format.ts';
import type { Counter } from '../../core/measure.ts';
import { IconButton, NumberInput, useEcho } from '../kit/index.ts';
import styles from './Meal.module.css';

interface PartProps extends Counter {
  value: number;
  /** « g » ou « ml », à la suite du nombre ; absente, il compte des parts. */
  unit?: string | undefined;
  /** Ce qui se compte, sous le nom : « œuf sans coquille ». */
  what?: string | undefined;
  /** Peut rendre la promesse de write(). */
  onChange: (value: number) => unknown;
}

/** « Ma part », − 300 g + (J3, J4). Les touchers rapides s'ajoutent, sans attendre la base. */
export function Part({ value, unit, what, onChange, step, min, max }: PartProps) {
  const id = useId();
  const [shown, change] = useEcho(value, onChange);
  const decimals = !unit ? 2 : shown < 10 ? 1 : 0;
  const button = (name: string, icon: 'minus' | 'plus', direction: 1 | -1) => {
    const next = step(shown, direction);
    return <IconButton label={name} icon={icon} tone="raised" disabled={next === null} onPress={() => next !== null && change(next)} />;
  };
  return (
    <div className={styles.part} role="group" aria-label="Ma part">
      <label htmlFor={id}>
        Ma part
        {what && <small aria-hidden="true">{what}</small>}
      </label>
      <div className={styles.dial}>
        {button('Moins', 'minus', -1)}
        <span className={styles.weight} style={{ '--chars': fmt(shown, decimals).length } as CSSProperties}>
          <NumberInput
            id={id}
            className={styles.field}
            value={shown}
            onChange={(next) => next !== null && change(next)}
            decimals={decimals}
            min={min}
            max={max}
          />
          {unit && <span aria-hidden="true">{unit}</span>}
        </span>
        {button('Plus', 'plus', 1)}
      </div>
    </div>
  );
}
