import { useId } from 'react';
import styles from './Segments.module.css';

interface SegmentsProps<T extends string | number> {
  /** Nom du groupe, pour VoiceOver. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** De deux à quatre choix courts, dans une seule gélule : une période, homme ou femme. Au-delà, Choice. */
export function Segments<T extends string | number>({ label, options, value, onChange }: SegmentsProps<T>) {
  const name = useId();
  return (
    <div className={styles.group} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value} className={styles.option}>
          <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}
