import { useRef, useState } from 'react';
import { dayOf } from '../../core/day.ts';
import type { Target } from '../../core/types.ts';
import { activeSetup, applyProposal, type Proposal } from '../../db/setups.ts';
import { clearState } from '../../db/state.ts';
import { saveTargets, targetOn } from '../../db/targets.ts';
import { useDraft } from '../drafts.ts';
import { Button, List, MACROS, NumberField, Panel, Row, Screen } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import { back, push, useNav } from '../nav.ts';
import { floorText, restOn } from '../targets/floor.ts';
import { edit, EMPTY, isComplete, problem, type TargetForm } from '../targets/form.ts';
import { Glyph, Overview } from '../targets/Overview.tsx';
import styles from './TargetsScreen.module.css';

/** `from` : la cible d'où part la saisie. Un autre setup activé entre-temps, elle ne vaut plus. */
interface TargetDraft {
  form: TargetForm;
  from: string;
}

/** Le champ garde ce qui est tapé : ramené à la borne sans le dire, il tromperait. C'est problem() qui refuse (C3). */
const ANY = { min: 0, max: Infinity, integer: true } as const;

/** Les cibles (partie 11, C1 à C6). `proposed` : les nombres de l'estimation, à ajuster (C18). */
export function TargetsScreen({ proposed }: { proposed?: Proposal }) {
  const today = useNav((state) => state.today);
  const isPast = useNav((state) => state.day < state.today);
  const found = useLive(
    async (db) => ({
      saved: await targetOn(db, today),
      setup: await activeSetup(db),
      rest: proposed ? proposed.trace.bmr + (proposed.trace.milk ?? 0) : await restOn(db, today),
    }),
    [today],
  );
  // « Ajuster » s'ouvre par-dessus l'estimation, elle-même ouverte depuis Cibles : chacun sa saisie.
  const [draft, setDraft] = useDraft<TargetDraft | null>(proposed ? 'draft.adjust' : 'draft.targets', null);
  const [saving, setSaving] = useState(false);
  /** Les quatre nombres d'avant la frappe : retaper les mêmes glucides ne doit pas déplacer les calories (C1). */
  const start = useRef<{ field: keyof Target } & TargetDraft>(null);

  if (!found) return <Screen title="Cibles">{null}</Screen>;
  const { saved, setup, rest } = found;
  const { kcal, protein, carbs, fat } = proposed?.target ?? saved ?? EMPTY;
  const initial: TargetForm = { kcal, protein, carbs, fat };
  const from = JSON.stringify([proposed ? null : saved?.setup_id, initial]);
  const form = draft?.from === from ? draft.form : initial;

  const field = (key: keyof Target) => ({
    ...ANY,
    value: form[key],
    onChange: (value: number | null) => {
      if (start.current?.field !== key || start.current.from !== from) start.current = { field: key, form, from };
      setDraft({ form: edit(start.current.form, key, value), from });
    },
  });
  const wrong = problem(form);
  const low = !wrong && form.kcal !== null && rest !== null ? floorText(form.kcal, rest) : null; // C17 : sans bloquer
  /** Rien de posé : l'estimation est l'action de l'écran, jusqu'à ce qu'on tape soi-même. */
  const first = !proposed && !saved;
  const untouched = first && Object.values(form).every((x) => x === null);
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
        <Button tone={untouched ? 'secondary' : 'primary'} wide disabled={saving || !isComplete(form) || !!wrong} onPress={() => void save()}>
          Enregistrer
        </Button>
      }
    >
      <Panel>
        <div role="group" aria-label="Ta cible">
          <Overview kcal={form.kcal} macros={form} size="huge" />
        </div>
      </Panel>
      {first && (
        <Button tone={untouched ? 'primary' : 'secondary'} icon="scale" wide onPress={() => push({ name: 'estimate' })}>
          Estimer mes calories
        </Button>
      )}
      {!first && !proposed && (
        <List>
          <Row title="Setup" icon="star" value={setup?.name ?? 'Aucun'} onPress={() => push({ name: 'setups' })} />
          <Row title="Estimer mes calories" icon="scale" onPress={() => push({ name: 'estimate' })} />
        </List>
      )}
      {isPast && <p className={styles.today}>Vaut dès aujourd'hui&nbsp;; les jours passés gardent leur cible.</p>}
      <List>
        <NumberField label="Calories" leading={<Glyph of="kcal" />} unit="kcal" {...field('kcal')} />
        {MACROS.map(({ key, label }) => (
          <NumberField key={key} label={label} leading={<Glyph of={key} />} unit="g" {...field(key)} />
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
    </Screen>
  );
}
