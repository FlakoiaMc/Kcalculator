import { Button } from '../kit/index.ts';
import { push } from '../nav.ts';
import styles from './Add.module.css';

/** Les autres façons d'ajouter, tant que rien n'est tapé (partie 6). Une façon de plus : un bouton de plus, la rangée passe à la ligne. */
export function Ways(target: { entryId?: number; replaceLineId?: number }) {
  return (
    <div className={styles.ways}>
      <Button icon="barcode" onPress={() => push({ name: 'scanner', ...target })}>
        Code-barres
      </Button>
    </div>
  );
}
