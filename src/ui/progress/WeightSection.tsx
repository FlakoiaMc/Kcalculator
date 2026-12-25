import { useState } from 'react';
import { addDays } from '../../core/day.ts';
import { fmt, signed } from '../../core/format.ts';
import { Button, Icon, Panel, Segments } from '../kit/index.ts';
import { push } from '../nav.ts';
import { changes, type Weighing } from '../../core/trends.ts';
import { WeightChart } from './WeightChart.tsx';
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
  /** La part du chemin vers le poids visé. */
  share: number | null;
  goal: number | null;
  today: string;
}

/** « Courbe de poids » (S2), et ce qu'elle a bougé. */
export function WeightSection({ list, share, goal, today }: WeightSectionProps) {
  const [range, setRange] = useState(90);
  const shown = range ? list.filter(({ day }) => day >= addDays(today, -range)) : list;
  return (
    <Panel className={styles.block}>
      <div className={styles.head}>
        <h2 className={styles.title}>Courbe de poids</h2>
        {/* Jamais « 100 % » avant d'y être. */}
        {share !== null && <span className={styles.pill}>{fmt(Math.floor(share * 100 + 1e-9))}{'\u00a0'}% du chemin</span>}
      </div>
      {list.length < 2 ? (
        <>
          <p className={styles.quiet}>{list.length ? 'Encore une pesée pour tracer la courbe.' : 'La courbe se trace dès deux pesées.'}</p>
          <Button onPress={openWeights}>{list.length ? 'Ajouter une pesée passée' : 'Ajouter une pesée'}</Button>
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
