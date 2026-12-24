import type { Doubt as Found } from '../../core/foodForm.ts';
import { Button } from '../kit/index.ts';
import styles from './Entry.module.css';

/** Pourquoi une fiche est douteuse (P5) ; « Corriger », quand des kilojoules sont pris pour des calories. */
export function Doubt({ doubt, onCorrect }: { doubt: Found; onCorrect: (kcal: number) => void }) {
  const { text, kcal } = doubt;
  return (
    <div className={styles.doubt} role="note" aria-label="Valeurs douteuses">
      <p>{text}</p>
      {kcal !== undefined && <Button onPress={() => onCorrect(kcal)}>Corriger</Button>}
    </div>
  );
}
