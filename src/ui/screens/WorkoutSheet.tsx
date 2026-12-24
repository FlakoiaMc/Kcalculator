import { useState } from 'react';
import type { Activity } from '../../core/activities.ts';
import { fmt } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import type { Db } from '../../db/db.ts';
import { targetOn } from '../../db/targets.ts';
import { recentActivities, workoutsOn } from '../../db/workouts.ts';
import { useDraft } from '../drafts.ts';
import { stepBy } from '../estimate/choice.ts';
import { PaceField } from '../estimate/WeekSection.tsx';
import { Button, cx, EmptyState, Icon, List, NumberField, Row, SearchField, Segments, Sheet, Stepper } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { Family } from '../sport/Family.tsx';
import { changeWorkout, noteWorkout } from '../sport/note.ts';
import { Pick } from '../sport/Pick.tsx';
import { DURATION, fromWorkout, sessionKcal, startSession, toWorkout, type Session } from '../sport/session.ts';
import styles from '../sport/Sport.module.css';
import { bmrOn } from '../targets/floor.ts';

async function readAll(db: Db, day: string, workoutId: number | undefined) {
  return {
    recent: await recentActivities(db),
    bmr: await bmrOn(db, day),
    target: await targetOn(db, day),
    saved: (await workoutsOn(db, day)).find(({ id }) => id === workoutId),
  };
}

const MINUTES = { min: DURATION.min, max: DURATION.max };
const SHORTCUTS = [15, 30, 60, 90].map((value) => ({ value, label: `${value}\u00a0min` }));

/** Noter ou modifier une séance (S6). `day` : le jour affiché. */
export function WorkoutSheet({ day, workoutId }: { day: string; workoutId?: number }) {
  const found = useLive((db) => readAll(db, day, workoutId), [day, workoutId]);
  const [query, setQuery] = useState('');
  const [started, setStarted] = useDraft<Session | null>('draft.workout', null);
  const [picking, setPicking] = useState(!workoutId && !started);
  const [busy, setBusy] = useState(false);

  const session = started ?? (found?.saved && fromWorkout(found.saved));
  const pick = (activity: Activity) => {
    const last = found?.recent.find(({ activity_id }) => activity_id === activity.id)?.minutes;
    const fresh = startSession(activity, last);
    // Changer d'activité garde la durée réglée, et la séance qu'on modifie.
    setStarted(session ? { ...session, activity, name: activity.label } : fresh);
    setQuery('');
    setPicking(false);
  };

  if (picking)
    return (
      <Sheet
        title="Sport"
        full
        header={<SearchField label="Chercher un sport" value={query} onChange={setQuery} autoFocus />}
      >
        {found && <Pick query={query} recentIds={found.recent.map(({ activity_id }) => activity_id)} onPick={pick} />}
      </Sheet>
    );
  const title = workoutId ? 'Modifier la séance' : 'Sport';
  if (!found || !session)
    return (
      <Sheet title={title} full>
        {found && <EmptyState text="Cette séance n'existe plus." />}
      </Sheet>
    );

  const workout = toWorkout(session, found.bmr);
  const save = async () => {
    if (!workout) return;
    setBusy(true);
    try {
      await (workoutId ? changeWorkout(workoutId, workout) : noteWorkout(day, workout));
    } catch {
      setBusy(false); // write() a déjà montré l'erreur ; la saisie reste
    }
  };
  return (
    <Sheet
      title={title}
      full
      footer={
        <Button tone="primary" wide disabled={busy || !workout} onPress={() => void save()}>
          {workoutId ? 'Enregistrer' : 'Noter'}
        </Button>
      }
    >
      <Form session={session} bmr={found.bmr} target={found.target} onChange={setStarted} onOther={() => setPicking(true)} />
    </Sheet>
  );
}

interface FormProps {
  session: Session;
  bmr: number | null;
  target: { sport_mode: 'included' | 'daily'; delta: number } | null;
  onChange: (session: Session) => void;
  /** Choisir une autre activité. */
  onOther: () => void;
}

function Form({ session, bmr, target, onChange, onOther }: FormProps) {
  const { minutes, pace, byHand, typed } = session;
  const computed = sessionKcal(session, bmr);
  const isTyped = byHand || computed === null;
  const kcal = isTyped ? typed : computed;
  return (
    <div className={styles.stack}>
      <List>
        <Row title={session.name} detail="Changer d'activité" leading={<Family name={session.name} />} onPress={onOther} />
      </List>
      <div role="status">
        {kcal !== null && (
          <div className={cx(styles.block, styles.burnt)}>
            <p className={styles.kcal}>
              <Icon name="flame" size="2rem" />
              <strong>{fmt(kcal)}</strong>
              {'\u00a0'}kcal
            </p>
            <Effect kcal={kcal} target={target} />
          </div>
        )}
      </div>
      <div className={cx(styles.block, styles.duration)}>
        <Stepper
          label="Durée, en minutes"
          {...MINUTES}
          integer
          value={minutes}
          step={stepBy(5, MINUTES)}
          onChange={(next) => onChange({ ...session, minutes: next })}
        />
        <p className={styles.caption} aria-hidden="true">
          minutes
        </p>
        <Segments
          label="Durées courantes"
          options={SHORTCUTS}
          value={minutes}
          onChange={(next) => onChange({ ...session, minutes: next })}
        />
      </div>
      {session.activity?.id === 'run' && !isTyped && (
        <div className={styles.block}>
          <PaceField pace={pace} onChange={(next) => onChange({ ...session, pace: next })} />
        </div>
      )}
      {isTyped && (
        <List>
          <NumberField
            label="Calories"
            unit="kcal"
            min={0}
            max={5000}
            integer
            optional
            value={typed}
            onChange={(next) => onChange({ ...session, typed: next })}
          />
        </List>
      )}
      {computed === null ? (
        <p className={styles.note}>
          Pour les calculer, remplis ton corps dans Cibles, «{'\u00a0'}Estimer mes calories{'\u00a0'}».
        </p>
      ) : (
        <Button
          tone="quiet"
          onPress={() => onChange({ ...session, byHand: !byHand, typed: byHand ? typed : round(computed) })}
        >
          {byHand ? 'Calculer les calories' : 'Taper les calories'}
        </Button>
      )}
    </div>
  );
}

/** Ce que la séance change au budget du jour (C20). */
function Effect({ kcal, target }: { kcal: number; target: FormProps['target'] }) {
  if (!target) return <p className={styles.effect}>En plus de ta dépense de tous les jours.</p>;
  if (target.sport_mode === 'included') return <p className={styles.effect}>Déjà comptée dans ta cible.</p>;
  return (
    <p className={styles.gain}>
      +{fmt((1 + target.delta) * kcal)}
      {'\u00a0'}kcal à ton budget
    </p>
  );
}
