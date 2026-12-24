import { useLayoutEffect, useRef, useState } from 'react';
import { BODY_LIMITS } from '../../core/estimate.ts';
import { roundTo } from '../../core/numbers.ts';
import { Button, List, NumberField } from '../kit/index.ts';
import { weighToday } from './weight.ts';
import styles from './Progress.module.css';

const { min, max } = BODY_LIMITS.kg;

interface WeighFormProps {
  today: string;
  /** La dernière pesée, ou null : jamais pesé. */
  last: number | null;
  onDone: () => void;
}

/** « Peser » (S1) : un champ au dixième, clavier ouvert, prérempli par la dernière pesée. */
export function WeighForm({ today, last, onDone }: WeighFormProps) {
  const [kg, setKg] = useState(last);
  const [saving, setSaving] = useState(false);
  const form = useRef<HTMLDivElement>(null);
  const valid = kg !== null && roundTo(kg, 1) >= min && roundTo(kg, 1) <= max;

  // Encore dans le geste : c'est la condition d'iOS pour ouvrir le clavier.
  useLayoutEffect(() => form.current!.querySelector('input')!.focus(), []);

  const save = async () => {
    setSaving(true);
    try {
      await weighToday(today, roundTo(kg!, 1));
      onDone();
    } catch {
      setSaving(false); // write() a déjà montré l'erreur ; la saisie reste
    }
  };
  return (
    <div ref={form} className={styles.stack} role="dialog" aria-label="Peser">
      <List>
        {/* Sans bornes ici : hors d'elles, le champ se rangerait sur 30 ou 300 sans le dire. */}
        <NumberField label="Poids du jour" unit="kg" min={0} max={Infinity} decimals={1} optional value={kg} onChange={setKg} />
      </List>
      {kg !== null && !valid && (
        <p className={styles.note} role="status">
          Entre {min} et {max}
          {'\u00a0'}kg.
        </p>
      )}
      <div className={styles.actions}>
        <Button onPress={onDone}>Fermer</Button>
        <Button tone="primary" disabled={!valid || saving} onPress={() => void save()}>
          Enregistrer
        </Button>
      </div>
    </div>
  );
}
