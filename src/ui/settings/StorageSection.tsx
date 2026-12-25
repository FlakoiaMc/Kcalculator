import { useEffect, useState } from 'react';
import { fmt } from '../../core/format.ts';
import { Button, List, Row } from '../kit/index.ts';
import { forgetImages, imagesSize } from '../picture/store.ts';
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
            <SeenPictures />
          </div>
        )}
      </Row>
    </List>
  );
}

/** Les images d'aliments et de plats déjà vues, et de quoi les vider (D15) : elles reviennent du réseau, contrairement aux photos de repas. */
function SeenPictures() {
  const [size, setSize] = useState<number>();
  const read = () => imagesSize().then(setSize, () => setSize(0));
  useEffect(() => void read(), []);
  if (size === undefined) return null;
  return size ? (
    <>
      <p>{`Images vues\u00a0: ${weigh(size)}, gardées pour les revoir sans réseau.`}</p>
      <Button icon="trash" wide onPress={() => void forgetImages().then(read)}>
        Vider les images
      </Button>
    </>
  ) : (
    <p>Aucune image gardée.</p>
  );
}

const weigh = (bytes: number) => (bytes < 2 ** 20 ? `${Math.ceil(bytes / 1024)}\u00a0Ko` : `${fmt(bytes / 2 ** 20, 1)}\u00a0Mo`);
