import { Button, Sheet } from '../kit/index.ts';
import styles from './Correction.module.css';

interface PhraseProps {
  text: string;
  onChange: (text: string) => void;
  busy: boolean;
  onSend: () => void;
}

/** Ce qui ne va pas, en une phrase. */
export function Phrase({ text, onChange, busy, onSend }: PhraseProps) {
  return (
    <Sheet title="Corriger">
      <div className={styles.stack}>
        <textarea
          className={styles.field}
          aria-label="Ce qui change"
          placeholder="Le riz faisait 200 g, et il y avait une cuillère d'huile"
          rows={3}
          maxLength={500}
          data-autofocus
          value={text}
          onChange={({ target }) => onChange(target.value)}
        />
        <Button tone="primary" wide disabled={busy || !text.trim()} onPress={onSend}>
          Envoyer
        </Button>
      </div>
    </Sheet>
  );
}
