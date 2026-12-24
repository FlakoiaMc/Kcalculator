import { useEffect, useState } from 'react';
import { Card, Section } from '../kit/index.ts';
import { isPersistent } from '../storage.ts';
import styles from './settings.module.css';

/** Stockage durable (D9). */
export function StorageSection() {
  const [granted, setGranted] = useState<boolean | null>(null);
  useEffect(() => void isPersistent().then(setGranted), []);
  return (
    <Section title="Stockage">
      <Card>
        <div className={styles.text}>
          {granted !== null && (
            <p>
              {granted
                ? "Stockage durable accordé\u00a0: l'iPhone n'effacera pas tes repas de lui-même."
                : "Stockage durable non accordé\u00a0: l'iPhone peut effacer tes repas s'il manque de place."}
            </p>
          )}
          <p>Supprimer l'icône de KCalculator efface tes repas. Exporte-les avant.</p>
        </div>
      </Card>
    </Section>
  );
}
