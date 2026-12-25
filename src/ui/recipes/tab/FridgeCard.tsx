import { Button } from '../../kit/index.ts';
import { push } from '../../nav.ts';
import styles from './Tab.module.css';

/** « Scanner mon frigo » (F1). Le rond de l'appareil photo est le seul orange de l'écran, hors du + ; toute la carte le touche. */
export const FridgeCard = () => (
  <div className={styles.fridge}>
    <span className={styles.shelf}>
      <img src="frigo.webp" alt="" decoding="async" />
    </span>
    <p className={styles.says} aria-hidden="true">
      <b>Scanner mon frigo</b>
      <span>Cuisiner avec ce que tu as</span>
    </p>
    <Button tone="primary" icon="camera" label="Scanner mon frigo : cuisiner avec ce que tu as" onPress={() => push({ name: 'fridge' })}>
      {null}
    </Button>
  </div>
);
