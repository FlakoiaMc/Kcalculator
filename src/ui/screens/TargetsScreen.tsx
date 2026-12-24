import { useRef, useState } from 'react';
import { dayOf } from '../../core/day.ts';
import { TARGET_LIMITS } from '../../core/targets.ts';
import type { Target } from '../../core/types.ts';
import { saveTargets, targetOn } from '../../db/targets.ts';
import { useDraft } from '../drafts.ts';
import { Button, List, MacroDot, MACROS, NumberField, Screen } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import { back, useNav } from '../nav.ts';
import { edit, EMPTY, isComplete, problem, type TargetForm } from '../targets/form.ts';
import styles from './TargetsScreen.module.css';

/** Les cibles (partie 11, C1 à C6). */
export function TargetsScreen() {
  const today = useNav((state) => state.today);
  const saved = useLive((db) => targetOn(db, today), [today]);
  const [draft, setDraft] = useDraft<TargetForm | null>('draft.targets', null);
  const [saving, setSaving] = useState(false);
  /** Les quatre nombres d'avant la frappe : retaper les mêmes glucides ne doit pas déplacer les calories (C1). */
  const start = useRef<{ field: keyof Target; form: TargetForm }>(null);

  const form = draft ?? (saved === undefined ? undefined : (saved ?? EMPTY));
  if (!form) return <Screen title="Cibles">{null}</Screen>;

  const field = (key: keyof Target) => ({
    ...TARGET_LIMITS[key],
    integer: true,
    value: form[key],
    onChange: (value: number | null) => {
      if (start.current?.field !== key) {
        const { kcal, protein, carbs, fat } = form;
        start.current = { field: key, form: { kcal, protein, carbs, fat } };
      }
      setDraft(edit(start.current.form, key, value));
    },
  });
  const wrong = problem(form);
  const save = async () => {
    if (!isComplete(form)) return;
    setSaving(true);
    try {
      await write((db) => saveTargets(db, form, dayOf(new Date())));
      back();
    } catch {
      setSaving(false); // write() a déjà montré l'erreur ; la saisie reste
    }
  };

  return (
    <Screen
      title="Cibles"
      footer={
        <Button tone="primary" wide disabled={saving || !isComplete(form) || !!wrong} onPress={() => void save()}>
          Enregistrer
        </Button>
      }
    >
      <List>
        <NumberField label="Calories" unit="kcal" {...field('kcal')} />
        {MACROS.map(({ key, label }) => (
          <NumberField key={key} label={label} leading={<MacroDot macro={key} />} unit="g" {...field(key)} />
        ))}
      </List>
      <div className={styles.notes}>
        <p className={styles.problem} role="status">
          {wrong}
        </p>
        <p className={styles.help}>
          Les calories mangées viennent de la base, fibres et alcool compris : elles peuvent s'écarter un peu du calcul
          fait avec les macros.
        </p>
      </div>
    </Screen>
  );
}
