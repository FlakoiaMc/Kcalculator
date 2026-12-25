import { useId } from 'react';
import { GOALS } from '../../core/activities.ts';
import { fmt } from '../../core/format.ts';
import { Button, List, Section, StepperField } from '../kit/index.ts';
import { GoalFace } from '../setups/GoalTile.tsx';
import tiles from '../setups/GoalTile.module.css';
import { goalOf, PER_KG, stepBy, type EstimatorChoice } from './choice.ts';
import { NURSING_LOSS } from './NursingRows.tsx';
import { sendSnapped } from './WeekSection.tsx';
import styles from './Estimate.module.css';

function gapText(delta: number): string {
  if (!delta) return 'Autant que ta dépense.';
  return `${fmt(Math.abs(delta) * 100)} % ${delta < 0 ? 'sous' : 'au-dessus de'} ta dépense.`;
}

/** Les repères de la V1, selon l'écart. */
function gramsText(delta: number): string {
  if (delta <= -0.2) return 'En sèche, 2,3 à 3,1 g/kg de protéines aident à garder le muscle ; 0,8 à 1 g/kg de lipides, jamais moins.';
  if (delta > 0) return 'Pour prendre du muscle, 1,6 à 2,2 g/kg de protéines : au-delà, pas de bénéfice connu. Lipides : 0,8 à 1,5 g/kg.';
  return 'Repères : 1,6 à 2,4 g/kg de protéines, 0,8 à 1,5 g/kg de lipides.';
}

interface GoalSectionProps {
  choice: EstimatorChoice;
  /** Elle allaite : un objectif de perte ne se décide pas ici (C25). */
  nursing: boolean;
  onChange: (choice: EstimatorChoice) => void;
}

/** L'objectif et les grammes par kilo (C9, C14). */
export function GoalSection({ choice, nursing, onChange }: GoalSectionProps) {
  const goal = goalOf(choice.goal);
  const group = useId();
  const perKg = (key: 'protein' | 'fat', label: string, advised: number) => {
    const { step, ...limits } = PER_KG[key];
    return (
      <StepperField
        label={label}
        {...limits}
        value={choice[key] ?? advised}
        step={stepBy(step, limits)}
        onChange={(x) => sendSnapped(x, step, (kept) => onChange({ ...choice, [key]: kept }))}
      />
    );
  };
  return (
    <>
      <Section title="Objectif">
        <div className={styles.stack}>
          <div className={tiles.grid} role="radiogroup" aria-label="Objectif">
            {GOALS.map(({ id, label, delta }) => (
              <label key={id} className={tiles.tile}>
                <input
                  type="radio"
                  name={group}
                  aria-label={label}
                  aria-describedby={`${group}-${id}`}
                  checked={choice.goal === id}
                  onChange={() => onChange({ ...choice, goal: id })}
                />
                <GoalFace label={label} delta={delta} deltaId={`${group}-${id}`} />
              </label>
            ))}
          </div>
          <p className={styles.help}>{gapText(goal.delta)}</p>
          {nursing && goal.delta < 0 && <p className={styles.help}>{NURSING_LOSS}</p>}
        </div>
      </Section>
      <Section title="Protéines et lipides" aside="g par kg">
        <div className={styles.stack}>
          <List>
            {perKg('protein', 'Protéines', goal.proteinPerKg)}
            {perKg('fat', 'Lipides', goal.fatPerKg)}
          </List>
          <p className={styles.help}>{gramsText(goal.delta)} Les glucides prennent le reste.</p>
          {(choice.protein !== null || choice.fat !== null) && (
            <Button onPress={() => onChange({ ...choice, protein: null, fat: null })}>Valeurs conseillées</Button>
          )}
        </div>
      </Section>
    </>
  );
}
