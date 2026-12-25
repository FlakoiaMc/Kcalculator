import { useId } from 'react';
import { BLOCK_OF } from '../../core/gauge.ts';
import { SECTION_LABELS } from '../../core/meal.ts';
import { SECTIONS, type Section } from '../../core/types.ts';
import { cx, Icon, type IconName } from '../kit/index.ts';
import styles from './SectionChoice.module.css';

/** Matin, Midi, Soir, en tête de la feuille d'ajout (J31) : de vrais boutons radio, chacun à sa couleur. */
export function SectionChoice({ value, onChange }: { value: Section; onChange: (section: Section) => void }) {
  const name = useId();
  return (
    <div className={styles.track} role="radiogroup" aria-label="Section">
      {SECTIONS.map((section) => (
        <label key={section} className={cx(styles.option, styles[section])}>
          <input type="radio" name={name} checked={section === value} onChange={() => onChange(section)} />
          <span>
            <Icon name={BLOCK_OF[section] as IconName} size={20} />
            {SECTION_LABELS[section]}
          </span>
        </label>
      ))}
    </div>
  );
}
