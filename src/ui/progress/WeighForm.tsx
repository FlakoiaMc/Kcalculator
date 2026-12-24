import { useLayoutEffect, useRef, useState } from 'react';
import { BODY_LIMITS } from '../../core/estimate.ts';
import { roundTo } from '../../core/numbers.ts';
import { Button, DayField, List, NumberField } from '../kit/index.ts';
import { useNav } from '../nav.ts';
import { saveKg } from './weight.ts';
import styles from './Progress.module.css';

const { min, max } = BODY_LIMITS.kg;

interface WeighFormProps {
  /** « Peser », « Ajouter une pesée », « Corriger la pesée ». */
  label: string;
  day: string;
  /** Prérempli par la dernière pesée, ou celle qu'on corrige ; null : jamais pesé. */
  kg: number | null;
  /** Laisse choisir la date. */
  dated?: boolean;
  /** Corrige la pesée de `day`, qu'un changement de date déplace. */
  correcting?: boolean;
  onDone: () => void;
}

/** Une pesée (S1) : un champ au dixième, clavier ouvert. */
export function WeighForm({ label, day: start, kg: last, dated, correcting, onDone }: WeighFormProps) {
  const today = useNav((state) => state.today);
  const [day, setDay] = useState(start);
  const [kg, setKg] = useState(last);
  const [saving, setSaving] = useState(false);
  const form = useRef<HTMLDivElement>(null);
  const valid = kg !== null && roundTo(kg, 1) >= min && roundTo(kg, 1) <= max;

  // Encore dans le geste : c'est la condition d'iOS pour ouvrir le clavier.
  useLayoutEffect(() => form.current!.querySelector('input')!.focus(), []);

  const save = async () => {
    setSaving(true);
    try {
      await saveKg(day, roundTo(kg!, 1), correcting ? start : undefined);
      onDone();
    } catch {
      setSaving(false); // write() a déjà montré l'erreur ; la saisie reste
    }
  };
  return (
    <div ref={form} className={styles.form} role="dialog" aria-label={label}>
      <List>
        {/* Sans bornes ici : hors d'elles, le champ se rangerait sur 30 ou 300 sans le dire. */}
        <NumberField
          {...{ label: dated ? 'Poids' : 'Poids du jour', unit: 'kg', min: 0, max: Infinity, decimals: 1 }}
          optional
          value={kg}
          onChange={setKg}
        />
        {dated && <DayField label="Date" value={day} onChange={setDay} />}
      </List>
      {kg !== null && !valid && (
        <p className={styles.note} role="status">
          Entre {min} et {max}
          {'\u00a0'}kg.
        </p>
      )}
      {day > today && (
        <p className={styles.note} role="status">
          Choisis aujourd'hui ou un jour passé.
        </p>
      )}
      <div className={styles.actions}>
        <Button tone="quiet" onPress={onDone}>
          Fermer
        </Button>
        <Button tone="primary" disabled={!valid || day > today || saving} onPress={() => void save()}>
          Enregistrer
        </Button>
      </div>
    </div>
  );
}
