import { writeState } from '../../db/state.ts';
import { Button, Card } from '../kit/index.ts';
import { write } from '../live.ts';
import { push } from '../nav.ts';
import styles from './Extras.module.css';
import { LATER, type Shift } from './recalc.ts';

/**
 * Une pesée déplace la cible, par le poids ou la masse grasse (C22, S25), ou l'enfant allaité a grandi (C25) : rien ne change sans l'estimation, et
 * « Plus tard » vaut jusqu'au changement suivant.
 */
export function Proposal({ shift: { why, ...now } }: { shift: Shift }) {
  return (
    <Card>
      <div className={styles.proposal}>
        <p>{why === 'nursing' ? "L'allaitement" : 'Ta dernière pesée'} change ta cible : la recalculer ?</p>
        <Button onPress={() => push({ name: 'estimate', fresh: true })}>Voir</Button>
        <Button tone="quiet" onPress={() => void write((db) => writeState(db, LATER, now)).catch(() => {})}>
          Plus tard
        </Button>
      </div>
    </Card>
  );
}
