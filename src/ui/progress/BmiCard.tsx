import { fmt } from '../../core/format.ts';
import { bmi } from '../../core/progress.ts';
import { Button, Panel } from '../kit/index.ts';
import { push } from '../nav.ts';
import styles from './Progress.module.css';

/** L'indice de masse corporelle : un nombre, sans couleur ni commentaire (S2). */
export function BmiCard({ kg, height }: { kg: number | null; height: number | null }) {
  const missing = [height === null && 'taille', kg === null && 'poids'].filter(Boolean).join(', ');
  return (
    <Panel className={styles.block}>
      <div>
        <h2 className={styles.title}>IMC</h2>
        <p className={styles.tiny}>Indice de masse corporelle</p>
      </div>
      <p className={styles.huge}>{missing ? '?' : fmt(bmi(kg!, height!), 1)}</p>
      {missing && (
        <>
          <p className={styles.quiet}>Il manque : {missing}.</p>
          <Button onPress={() => push({ name: 'estimate' })}>Compléter</Button>
        </>
      )}
    </Panel>
  );
}
