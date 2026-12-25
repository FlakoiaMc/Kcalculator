import { BODY_LIMITS } from '../../../core/estimate.ts';
import type { Weighing } from '../../../core/trends.ts';
import type { BodyGoal } from '../../../db/body.ts';
import { List, Medallion, NumberField, Section, Segments, useEcho } from '../../kit/index.ts';
import styles from '../Body.module.css';
import { aimAt, setGoal } from '../weight.ts';
import { BOTH, fmtFat, MEASURES, worthText } from './measure.ts';

/** L'objectif, en kilos ou en masse grasse : changer de l'un à l'autre n'efface rien (S25). Il ne change aucune cible. */
export function GoalFields({ goal, list }: { goal: BodyGoal; list: readonly Weighing[] }) {
  const [measure, choose] = useEcho(goal.measure, aimAt);
  const { goal: label, unit } = MEASURES[measure];
  const fat = measure === 'body_fat' ? goal.body_fat : null;
  const worth = worthText(list, fat);
  return (
    <Section title="Objectif">
      <div className={styles.goal}>
        <Segments label="Objectif en" options={BOTH} value={measure} onChange={choose} />
        <List>
          <NumberField
            key={measure}
            label={label}
            leading={<Medallion icon="scale" />}
            unit={unit}
            {...BODY_LIMITS[measure]}
            decimals={1}
            optional
            value={goal[measure]}
            onChange={(value) => setGoal(measure, value)}
          />
        </List>
        {fat !== null && (
          <p className={styles.worth}>
            {worth ? `${fmtFat(fat)}, ${worth}.` : 'Note ta masse grasse en te pesant : tu verras ce que ça fait en poids.'}
          </p>
        )}
      </div>
    </Section>
  );
}
