import { useState } from 'react';
import { flushSync } from 'react-dom';
import { dayTitle } from '../../core/day.ts';
import { BODY_LIMITS } from '../../core/estimate.ts';
import { Button, Card, List, NumberField, Row, Section } from '../kit/index.ts';
import { WeighForm } from './WeighForm.tsx';
import { WeightChart, type Weighing } from './WeightChart.tsx';
import { setGoal } from './weight.ts';
import { fmtKg } from './words.ts';
import styles from './Progress.module.css';

interface WeightSectionProps {
  /** La plus ancienne d'abord. */
  list: readonly Weighing[];
  goal: number | null;
  today: string;
}

/** Poids : courbe, dernière pesée, « Peser », poids visé (S1, S2). */
export function WeightSection({ list, goal, today }: WeightSectionProps) {
  const [weighing, setWeighing] = useState(false);
  const last = list.at(-1);
  return (
    <Section title="Poids">
      <div className={styles.stack}>
        <Card>
          {list.length < 2 ? (
            <p className={styles.quiet}>Encore une pesée pour tracer la courbe.</p>
          ) : (
            <WeightChart key={`${last!.day} ${last!.kg}`} list={list} goal={goal} today={today} />
          )}
        </Card>
        {weighing ? (
          <WeighForm today={today} last={last?.kg ?? null} onDone={() => setWeighing(false)} />
        ) : (
          <Button tone="primary" wide onPress={() => flushSync(() => setWeighing(true))}>
            Peser
          </Button>
        )}
        <List>
          {last && <Row title="Dernière pesée" value={fmtKg(last.kg)} detail={dayTitle(last.day, today)} />}
          <NumberField label="Poids visé" unit="kg" {...BODY_LIMITS.kg} decimals={1} optional value={goal} onChange={setGoal} />
        </List>
      </div>
    </Section>
  );
}
