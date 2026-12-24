import { GOALS, type GoalId } from '../../core/activities.ts';
import { fmt } from '../../core/format.ts';
import { Button, Choice, List, Section, StepperField } from '../kit/index.ts';
import { goalOf, PER_KG, stepBy, type EstimatorChoice } from './choice.ts';
import { sendSnapped } from './WeekSection.tsx';
import styles from './Estimate.module.css';

const OPTIONS = GOALS.map(({ id, label }) => ({ value: id, label }));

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

/** L'objectif et les grammes par kilo (C9, C14). */
export function GoalSection({ choice, onChange }: { choice: EstimatorChoice; onChange: (choice: EstimatorChoice) => void }) {
  const goal = goalOf(choice.goal);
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
          <Choice<GoalId> label="Objectif" options={OPTIONS} value={choice.goal} onChange={(id) => onChange({ ...choice, goal: id })} />
          <p className={styles.help}>{gapText(goal.delta)}</p>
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
