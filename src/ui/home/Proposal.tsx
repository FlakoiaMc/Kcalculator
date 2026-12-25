import type { Weighing } from '../../core/trends.ts';
import { writeState } from '../../db/state.ts';
import { Button, Card } from '../kit/index.ts';
import { write } from '../live.ts';
import { push } from '../nav.ts';
import styles from './Extras.module.css';
import { LATER } from './recalc.ts';

/** « Ton poids a changé » (C22) : rien ne change sans l'estimation, et « Plus tard » vaut jusqu'à la pesée suivante. */
export function Proposal({ weighing }: { weighing: Weighing }) {
  return (
    <Card>
      <div className={styles.proposal}>
        <p>Ton poids a changé : recalculer ta cible ?</p>
        <Button onPress={() => push({ name: 'estimate', fresh: true })}>Voir</Button>
        <Button tone="quiet" onPress={() => void write((db) => writeState(db, LATER, weighing)).catch(() => {})}>
          Plus tard
        </Button>
      </div>
    </Card>
  );
}
