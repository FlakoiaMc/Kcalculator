import { useState } from 'react';
import { addDays } from '../../core/day.ts';
import { fmt } from '../../core/format.ts';
import { Button, Icon, Panel, Segments } from '../kit/index.ts';
import { push } from '../nav.ts';
import { changes, goalShare, type Weighing } from '../../core/trends.ts';
import { WeightChart } from './WeightChart.tsx';
import { signed } from './words.ts';
import styles from './Progress.module.css';

const RANGES = [
  { value: 90, label: '90\u00a0j' },
  { value: 182, label: '6\u00a0mois' },
  { value: 365, label: '1\u00a0an' },
  { value: 0, label: 'Tout' },
];
const openWeights = () => push({ name: 'weights' });

interface WeightSectionProps {
  /** La plus ancienne d'abord. */
  list: readonly Weighing[];
  goal: number | null;
  today: string;
}

/** « Courbe de poids » (S2), et ce qu'elle a bougé. */
export function WeightSection({ list, goal, today }: WeightSectionProps) {
  const [range, setRange] = useState(90);
  const shown = range ? list.filter(({ day }) => day >= addDays(today, -range)) : list;
  const share = list.length && goal !== null ? goalShare(list[0]!.kg, list.at(-1)!.kg, goal) : null;
  return (
    <Panel className={styles.block}>
      <div className={styles.head}>
        <h2 className={styles.title}>Courbe de poids</h2>
        {/* Jamais « 100 % » avant d'y être. */}
        {share !== null && <span className={styles.pill}>{fmt(Math.floor(share * 100 + 1e-9))}{'\u00a0'}% du chemin</span>}
      </div>
      {list.length < 2 ? (
        <>
          <p className={styles.quiet}>Encore une pesée pour tracer la courbe.</p>
          <Button onPress={openWeights}>Ajouter une pesée passée</Button>
        </>
      ) : (
        <>
          {shown.length < 2 ? (
            <p className={styles.quiet}>Moins de deux pesées sur cette période.</p>
          ) : (
            <WeightChart key={range} list={shown} goal={goal} today={today} />
          )}
          <Segments label="Période de la courbe" options={RANGES} value={range} onChange={setRange} />
          <button type="button" className={styles.changes} onClick={openWeights}>
            <span className={styles.changesHead}>
              Variations
              <Icon name="next" size="1rem" />
            </span>
            {changes(list, today).map(({ label, kg }) => (
              <span key={label} className={styles.change}>
                <span className={styles.tiny}>{label} </span>
                <span className={styles.figure}>
                  {kg === null ? '?' : signed(kg, 1)}
                  {'\u00a0'}kg{' '}
                </span>
              </span>
            ))}
          </button>
        </>
      )}
    </Panel>
  );
}
