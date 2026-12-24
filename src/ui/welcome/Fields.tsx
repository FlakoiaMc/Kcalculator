import { useId, type ReactNode } from 'react';
import { fmt } from '../../core/format.ts';
import { cx, Medallion, NumberInput, Panel, type IconName } from '../kit/index.ts';
import { fits, type Range } from './plan.ts';
import styles from './Welcome.module.css';

interface OptionsProps<T extends string | number> {
  /** Lu par VoiceOver. */
  label: string;
  options: readonly { value: T; label: string; detail?: string; aside?: string }[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  /** De gros nombres, quatre par rangée. */
  tiles?: boolean;
}

/** Les réponses, une grande carte chacune : de vrais boutons radio. */
export function Options<T extends string | number>({ label, options, value, onChange, tiles }: OptionsProps<T>) {
  const name = useId();
  return (
    <div className={cx(styles.options, tiles && styles.tiles)} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value} className={styles.option}>
          <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span className={styles.face}>
            <span className={styles.name}>
              <strong>{option.label}</strong>
              {option.detail && <span className={styles.detail}> {option.detail}</span>}
            </span>
            {option.aside && <span className={styles.aside}> {option.aside}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}

interface BigNumberFieldProps {
  label: string;
  unit: string;
  value: number | null | undefined;
  limits: Range;
  decimals: number;
  onChange: (value: number | null) => void;
}

/** Un nombre énorme. Hors bornes, il reste affiché et ses bornes se disent dessous (C10). */
export function BigNumberField({ label, unit, value = null, limits, decimals, onChange }: BigNumberFieldProps) {
  const id = useId();
  return (
    <Panel>
      <label className={styles.fieldName} htmlFor={id}>
        {label}
      </label>
      <div className={styles.field}>
        <NumberInput
          id={id}
          className={styles.input}
          value={value}
          onChange={onChange}
          decimals={decimals}
          integer={!decimals}
          {...{ min: 0, max: Infinity, optional: true }}
        />
        <span className={styles.unit} aria-hidden="true" onClick={() => document.getElementById(id)!.focus()}>
          {unit}
        </span>
      </div>
      <Bounds value={value} limits={limits} unit={unit} />
    </Panel>
  );
}

export function Bounds({ value, limits, unit }: { value: number | null; limits: Range; unit: string }) {
  if (value === null || fits(value, limits)) return null;
  return <p className={styles.bounds}>{`Entre ${fmt(limits.min)} et ${fmt(limits.max)}\u00a0${unit}.`}</p>;
}

/** Ce que fait l'appli, en une ligne à pictogramme. */
export function Feature({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <li className={styles.feature} data-decor>
      <Medallion icon={icon} />
      <span className={styles.name}>
        <strong>{title}</strong>
        <span className={styles.detail}> {children}</span>
      </span>
    </li>
  );
}
