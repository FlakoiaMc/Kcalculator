import { useRef, useState } from 'react';
import { dayOf } from '../../core/day.ts';
import { TARGET_LIMITS } from '../../core/targets.ts';
import type { Target } from '../../core/types.ts';
import { activeSetup, applyProposal, type Proposal } from '../../db/setups.ts';
import { clearState } from '../../db/state.ts';
import { saveTargets, targetOn } from '../../db/targets.ts';
import { useDraft } from '../drafts.ts';
import { ActionRow, Button, List, MacroDot, MACROS, NumberField, Row, Screen } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import { back, push, useNav } from '../nav.ts';
import { bmrOn, floorText } from '../targets/floor.ts';
import { edit, EMPTY, isComplete, problem, type TargetForm } from '../targets/form.ts';
import styles from './TargetsScreen.module.css';

/** `from` : la cible d'où part la saisie. Un autre setup activé entre-temps, elle ne vaut plus. */
interface TargetDraft {
  form: TargetForm;
  from: string;
}

/** Les cibles (partie 11, C1 à C6). `proposed` : les nombres de l'estimation, à ajuster (C18). */
export function TargetsScreen({ proposed }: { proposed?: Proposal }) {
  const today = useNav((state) => state.today);
  const found = useLive(
    async (db) => ({
      saved: await targetOn(db, today),
      setup: await activeSetup(db),
      bmr: proposed ? proposed.trace.bmr : await bmrOn(db, today),
    }),
    [today],
  );
  // « Ajuster » s'ouvre par-dessus l'estimation, elle-même ouverte depuis Cibles : chacun sa saisie.
  const [draft, setDraft] = useDraft<TargetDraft | null>(proposed ? 'draft.adjust' : 'draft.targets', null);
  const [saving, setSaving] = useState(false);
  /** Les quatre nombres d'avant la frappe : retaper les mêmes glucides ne doit pas déplacer les calories (C1). */
  const start = useRef<{ field: keyof Target } & TargetDraft>(null);

  if (!found) return <Screen title="Cibles">{null}</Screen>;
  const { saved, setup, bmr } = found;
  const { kcal, protein, carbs, fat } = proposed?.target ?? saved ?? EMPTY;
  const initial: TargetForm = { kcal, protein, carbs, fat };
  const from = JSON.stringify([proposed ? null : saved?.setup_id, initial]);
  const form = draft?.from === from ? draft.form : initial;

  const field = (key: keyof Target) => ({
    ...TARGET_LIMITS[key],
    integer: true,
    value: form[key],
    onChange: (value: number | null) => {
      if (start.current?.field !== key || start.current.from !== from) start.current = { field: key, form, from };
      setDraft({ form: edit(start.current.form, key, value), from });
    },
  });
  const wrong = problem(form);
  const low = !wrong && form.kcal !== null && bmr !== null ? floorText(form.kcal, bmr) : null; // C17 : sans bloquer
  const save = async () => {
    if (!isComplete(form)) return;
    setSaving(true);
    try {
      const day = dayOf(new Date());
      await write(async (tx) => {
        if (!proposed) return saveTargets(tx, form, day);
        await applyProposal(tx, proposed, form, day);
        await clearState(tx, 'estimator'); // la saisie de l'estimation a servi
      });
      back();
      // Ajustée, l'estimation a servi : elle se ferme avec cet écran.
      const top = useNav.getState().layers.at(-1);
      if (proposed && top?.kind === 'screen' && top.screen.name === 'estimate') back();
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
      {!proposed && (
        <List>
          <Row title="Setup" value={setup?.name ?? 'Aucun'} onPress={() => push({ name: 'setups' })} />
        </List>
      )}
      <List>
        <NumberField label="Calories" unit="kcal" {...field('kcal')} />
        {MACROS.map(({ key, label }) => (
          <NumberField key={key} label={label} leading={<MacroDot macro={key} />} unit="g" {...field(key)} />
        ))}
      </List>
      <div className={styles.notes}>
        <p className={styles.problem} role="status">
          {wrong ?? low}
        </p>
        <p className={styles.help}>
          Les calories mangées viennent de la base, fibres et alcool compris : elles peuvent s'écarter un peu du calcul
          fait avec les macros.
        </p>
      </div>
      {!proposed && (
        <List>
          <ActionRow label="Estimer mes calories" icon="scale" onPress={() => push({ name: 'estimate' })} />
        </List>
      )}
    </Screen>
  );
}
