import { dayBlocks } from '../../core/gauge.ts';
import { useId, type ReactNode } from 'react';
import { fmt, fmtGrams } from '../../core/format.ts';
import { hide } from '../kit/hide.ts';
import { cx, Hero, NumberInput, Panel, StatCard, StatRow } from '../kit/index.ts';
import { fits, type Range } from './plan.ts';
import styles from './Welcome.module.css';

interface OptionsProps<T extends string | number> {
  /** Lu par VoiceOver. */
  label: string;
  options: readonly { value: T; label: string; detail?: string; aside?: string; sign?: ReactNode }[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  /** `tiles` : de gros nombres, quatre par rangée. `pair` : deux grandes cartes côte à côte. */
  layout?: 'tiles' | 'pair';
}

/** Les réponses, une grande carte chacune : de vrais boutons radio. */
export function Options<T extends string | number>({ label, options, value, onChange, layout }: OptionsProps<T>) {
  const name = useId();
  return (
    <div className={cx(styles.options, layout && styles[layout])} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value} className={styles.option}>
          <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span className={styles.face}>
            {option.sign}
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

/** L'appli telle qu'elle sera, faite avec ses vraies cartes. Une image : ni VoiceOver ni le doigt n'y entrent. */
export function Demo() {
  return (
    <div className={styles.demo} {...hide(true)}>
      <Hero number={fmt(1240)} suffix="kcal restantes" blocks={dayBlocks({ breakfast: 340, lunch: 520, dinner: 0 }, 2100)} onPress={() => {}} />
      <StatRow>
        <StatCard label="Protéines" value={fmtGrams(62)} state="restantes" ratio={0.59} tone="protein" icon="protein" />
        <StatCard label="Glucides" value={fmtGrams(148)} state="restants" ratio={0.34} tone="carbs" icon="carbs" />
        <StatCard label="Lipides" value={fmtGrams(44)} state="restants" ratio={0.39} tone="fat" icon="fat" />
      </StatRow>
    </div>
  );
}

/** Un nombre qui répond à la question, sous le champ : « 30 ans », « 80 kg aujourd'hui ». */
export function Fact({ value, label }: { value: string; label: string }) {
  return (
    <Panel className={styles.fact!}>
      <strong>{value}</strong> <span className={styles.detail}>{label}</span>
    </Panel>
  );
}

/** Dessinés ici : le kit n'en a pas besoin ailleurs. */
export const SEX_SIGNS = {
  male: <Sign d="M14.2 9.8 20 4m0 0h-5m5 0v5" cx={9.8} cy={14.2} />,
  female: <Sign d="M12 14.6V21m-3-3h6" cx={12} cy={8.8} />,
};

function Sign({ d, cx, cy }: { d: string; cx: number; cy: number }) {
  return (
    <span className={styles.sign} data-decor>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx={cx} cy={cy} r={5.8} />
        <path d={d} />
      </svg>
    </span>
  );
}
