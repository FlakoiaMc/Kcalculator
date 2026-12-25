import { useState } from 'react';
import { addDays } from '../../core/day.ts';
import { changes, type Measure, type Reading } from '../../core/trends.ts';
import { Button, Icon, Panel, Segments } from '../kit/index.ts';
import { push } from '../nav.ts';
import { MEASURES } from './body/measure.ts';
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
  measure: Measure;
  /** La plus ancienne d'abord. */
  list: readonly Reading[];
  /** Ce qui est visé, dans la même mesure. */
  goal: number | null;
  today: string;
}

/** « Courbe de poids » ou « de masse grasse » (S2, S25), et ce qu'elle a bougé (S14). */
export function WeightSection({ measure, list, goal, today }: WeightSectionProps) {
  const [range, setRange] = useState(90);
  const words = MEASURES[measure];
  const shown = range ? list.filter(({ day }) => day >= addDays(today, -range)) : list;
  return (
    <Panel className={styles.block}>
      <h2 className={styles.title}>{words.curve}</h2>
      {list.length < 2 ? (
        <>
          <p className={styles.quiet}>{list.length ? words.one : words.empty}</p>
          <Button onPress={openWeights}>{list.length ? 'Ajouter une pesée passée' : 'Ajouter une pesée'}</Button>
        </>
      ) : (
        <>
          {shown.length < 2 ? (
            <p className={styles.quiet}>{words.few}</p>
          ) : (
            <WeightChart key={`${measure}${range}`} measure={measure} list={shown} goal={goal} today={today} />
          )}
          <Segments label="Période de la courbe" options={RANGES} value={range} onChange={setRange} />
          <button type="button" className={styles.changes} onClick={openWeights}>
            <span className={styles.changesHead}>
              Variations
              <Icon name="next" size="1rem" />
            </span>
            {changes(list, today).map(({ label, by }) => (
              <span key={label} className={styles.change}>
                <span className={styles.tiny}>{label} </span>
                <span className={styles.figure}>{words.change(by)} </span>
              </span>
            ))}
          </button>
        </>
      )}
    </Panel>
  );
}
