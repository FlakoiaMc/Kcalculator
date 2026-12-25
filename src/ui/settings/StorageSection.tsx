import { useEffect, useState } from 'react';
import { List, Row } from '../kit/index.ts';
import { isPersistent } from '../storage.ts';
import styles from './settings.module.css';

/** Stockage durable (D9). Replié quand tout va bien ; ouvert seul s'il faut exporter. */
export function StorageSection() {
  const [granted, setGranted] = useState<boolean | null>(null);
  const [toggled, setToggled] = useState<boolean>();
  useEffect(() => void isPersistent().then(setGranted), []);
  const open = toggled ?? granted === false;
  const state = granted === null ? '' : granted ? 'Durable' : 'Non garanti';
  return (
    <List>
      <Row
        title="Stockage"
        icon="install"
        value={state}
        spoken={['Stockage', state.toLowerCase(), open ? 'masquer le détail' : 'voir le détail'].filter(Boolean).join(', ')}
        onPress={() => setToggled(!open)}
      >
        {open && (
          <div className={styles.detail}>
            {granted !== null && (
              <p>
                {granted
                  ? "Stockage durable accordé\u00a0: l'iPhone n'effacera pas tes repas de lui-même."
                  : "Stockage durable non accordé\u00a0: l'iPhone peut effacer tes repas s'il manque de place."}
              </p>
            )}
            <p>Supprimer l'icône de KCalculator efface tes repas. Exporte-les avant. La sauvegarde ne contient pas les photos de repas.</p>
          </div>
        )}
      </Row>
    </List>
  );
}
