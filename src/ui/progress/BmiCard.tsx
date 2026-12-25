import { fmt } from '../../core/format.ts';
import { bmi } from '../../core/progress.ts';
import { Button, Panel } from '../kit/index.ts';
import { push } from '../nav.ts';
import styles from './Progress.module.css';

/** L'indice de masse corporelle : un nombre, sans couleur ni commentaire (S2). La taille se corrige dans l'estimation. */
export function BmiCard({ kg, height }: { kg: number | null; height: number | null }) {
  const missing = [height === null && 'taille', kg === null && 'poids'].filter(Boolean).join(', ');
  const size = missing ? '' : `${fmt(height!)}\u00a0cm`;
  return (
    <Panel className={styles.half}>
      <h2 className={styles.title}>IMC</h2>
      <div>
        <p className={styles.big}>{missing ? '?' : fmt(bmi(kg!, height!), 1)}</p>
        <p className={styles.tiny}>Indice de masse corporelle</p>
      </div>
      <p className={styles.tiny}>{missing ? `Il manque : ${missing}.` : `Ton poids, pour une taille de ${size}.`}</p>
      <div className={styles.foot}>
        <Button label={missing ? undefined : `Taille : ${size}, modifier`} onPress={() => push({ name: 'estimate' })}>
          {missing ? 'Compléter' : 'Modifier'}
        </Button>
      </div>
    </Panel>
  );
}
