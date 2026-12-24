import type { LineView } from '../../db/journal.ts';
import { Button } from '../kit/index.ts';
import { openSheet, push } from '../nav.ts';
import styles from './Entry.module.css';

/** Une ligne sans aliment (I11) : trois façons de lui en donner un, au poids déjà noté. */
export function FindFood({ line: { id, entry_id, name } }: { line: LineView }) {
  const target = { entryId: entry_id, replaceLineId: id };
  return (
    <div className={styles.ways} role="group" aria-label={`Compléter ${name}`}>
      <Button icon="search" onPress={() => openSheet({ name: 'add', ...target })}>
        Chercher
      </Button>
      <Button icon="barcode" onPress={() => push({ name: 'scanner', ...target })}>
        Scanner
      </Button>
      <Button
        icon="plus"
        onPress={() => {
          openSheet({ name: 'add', ...target }); // la fiche créée par-dessus elle remplace la ligne
          push({ name: 'food', seedName: name });
        }}
      >
        Créer
      </Button>
    </div>
  );
}
