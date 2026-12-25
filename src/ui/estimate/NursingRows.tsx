import { fmt } from '../../core/format.ts';
import { monthsOn, NURSING_AGE, nursingKcal, type Nursing } from '../../core/nursing.ts';
import { FieldRow, List, Switch } from '../kit/index.ts';
import { Bounds } from './Bounds.tsx';
import styles from './Estimate.module.css';

/** Ce qui s'ajoute, et pourquoi (C25). */
export function nursingText(nursing: Nursing, today: string): string {
  const kcal = nursingKcal(nursing, today);
  if (kcal === null) return "Ce que le lait demande en plus dépend de l'âge de l'enfant.";
  const months = monthsOn(nursing.birth!, today);
  const more = `+\u00a0${fmt(kcal)}\u00a0kcal par jour, pour un enfant ${months ? `de ${months}\u00a0mois` : "de moins d'un mois"}`;
  if (nursing.mixed) return `${more} : la moitié de ce que demande un allaitement au sein seulement.`;
  if (months >= 12) return `${more}. Un ordre de grandeur : après un an, tout dépend du nombre de tétées.`;
  if (months >= 6) return `${more}, qui mange aussi autre chose.`;
  return `${more} : l'énergie du lait, moins ce que ton corps prend dans ses réserves.`;
}

/** Le déficit épargne le lait ; le reste ne se décide pas ici. */
export const NURSING_LOSS = "Le déficit ne porte pas sur le lait. Perdre du poids en allaitant se voit avec ta sage-femme ou ton médecin.";

interface NursingRowsProps {
  nursing: Nursing | null;
  today: string;
  onChange: (nursing: Nursing | null) => void;
}

/** « J'allaite » : facultatif, et proposé aux femmes seulement (C25). */
export function NursingRows({ nursing, today, onChange }: NursingRowsProps) {
  return (
    <div className={styles.stack}>
      <List>
        <li>
          <Switch label="J'allaite" checked={!!nursing} onChange={(on) => onChange(on ? { birth: null, mixed: false } : null)} />
        </li>
        {nursing && (
          <>
            <FieldRow label="Naissance de l'enfant">
              {(id) => (
                <input
                  id={id}
                  type="date"
                  className={styles.date}
                  max={today}
                  value={nursing.birth ?? ''}
                  onChange={({ target }) => onChange({ ...nursing, birth: target.value || null })}
                />
              )}
            </FieldRow>
            <Bounds value={nursing.birth && monthsOn(nursing.birth, today)} limits={NURSING_AGE} unit="mois" />
            <li>
              <Switch label="Aussi du lait infantile" checked={nursing.mixed} onChange={(mixed) => onChange({ ...nursing, mixed })} />
            </li>
          </>
        )}
      </List>
      {nursing && (
        <p className={styles.help} role="status">
          {nursingText(nursing, today)}
        </p>
      )}
    </div>
  );
}
