import { useEffect, useState } from 'react';
import { useHasKey } from '../../ai/key.ts';
import { GOALS } from '../../core/activities.ts';
import { ageOn, BODY_LIMITS } from '../../core/estimate.ts';
import { fmt, fmtGrams, fmtKcal } from '../../core/format.ts';
import { roundTo } from '../../core/numbers.ts';
import { goalWeight, lastWeighing, readBody, readWeek } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { useDraft } from '../drafts.ts';
import { Button, List, MACROS, Panel, Row, StatCard, StatRow } from '../kit/index.ts';
import { useLayer } from '../layer.ts';
import { useLive, write } from '../live.ts';
import { back, useNav } from '../nav.ts';
import { floorText } from '../targets/floor.ts';
import { problem } from '../targets/form.ts';
import { toast } from '../toast.ts';
import { BigNumberField, Bounds, Feature, Options } from '../welcome/Fields.tsx';
import { markWelcomed } from '../welcome/first.ts';
import { Frame } from '../welcome/Frame.tsx';
import { canGoOn, DAYS, finish, keepBody, planOf, STEPS, type Answers, type Plan, type Step } from '../welcome/plan.ts';
import styles from '../welcome/Welcome.module.css';

/** Où en est le parcours : il reprend là s'il a été interrompu (D4). */
interface Progress {
  step: number;
  answers: Answers;
}
const START: Progress = { step: 0, answers: {} };

const QUESTIONS: Record<Step, { title: string; help?: string }> = {
  hello: { title: 'Bienvenue', help: 'Sept questions pour calculer tes calories. Tu peux passer à tout moment.' },
  sex: { title: 'Quel est ton sexe ?', help: 'Ton corps au repos ne dépense pas pareil.' },
  birth: { title: 'Quelle est ta date de naissance ?', help: 'La dépense change avec l’âge.' },
  size: { title: 'Ta taille et ton poids ?', help: 'Ce poids devient ta pesée du jour.' },
  day: { title: 'À quoi ressemble ta journée ?', help: 'Sans compter le sport.' },
  sport: { title: 'Combien de séances de sport par semaine ?', help: 'Facultatif.' },
  goal: { title: 'Quel est ton objectif ?', help: 'À droite, l’écart avec ce que tu dépenses.' },
  weight: { title: 'Quel poids vises-tu ?', help: 'Facultatif. Il se trace sur la courbe de Progrès.' },
  plan: { title: 'Ton plan' },
};

const SEXES = [{ value: 'male', label: 'Homme' }, { value: 'female', label: 'Femme' }] as const;
const HOURS = DAYS.map(({ id, label, hours }) => ({
  value: id,
  label,
  detail: `Assis ${fmt(hours.work)}\u00a0h, debout ${fmt(hours.domestic, 1)}\u00a0h, marche ${fmt(hours['walk-day'], 1)}\u00a0h`,
}));
const SESSIONS = [0, 1, 2, 3, 4, 5, 6, 7].map((value) => ({ value, label: String(value) }));
const AIMS = GOALS.map(({ id, label, delta }) => ({
  value: id,
  label,
  aside: `${delta > 0 ? '+' : ''}${fmt(delta * 100)}\u00a0%`,
}));

async function readKnown(db: Db, today: string) {
  return {
    body: await readBody(db),
    week: await readWeek(db),
    kg: (await lastWeighing(db, today))?.kg ?? null,
    goalKg: await goalWeight(db),
  };
}

/** Le parcours du premier lancement : huit écrans, puis le plan. Rien n'y est obligatoire pour noter (partie 3, règle 7). */
export function WelcomeScreen() {
  const { id } = useLayer();
  const today = useNav((state) => state.today);
  const known = useLive((db) => readKnown(db, today), [today]);
  const [{ step, answers: given }, setProgress] = useDraft<Progress>('draft.welcome', START);
  const [saving, setSaving] = useState(false);

  // Quitté par le geste retour, il est passé aussi : il ne se remontre pas au lancement suivant.
  useEffect(
    () => () => {
      if (!useNav.getState().layers.some((layer) => layer.id === id)) markWelcomed();
    },
    [id],
  );
  if (!known) return null;

  const { sex, birth, height } = known.body;
  const answers: Answers = { sex, birth, height, kg: known.kg, goalKg: known.goalKg, ...given };
  const name = STEPS[step]!;
  const plan = name === 'plan' ? planOf(answers, known.body, known.week, today) : null;
  const shown = plan?.floor ?? plan?.result;

  const go = (to: number) => setProgress({ step: to, answers: given });
  const answer = (part: Partial<Answers>) => setProgress({ step, answers: { ...given, ...part } });
  /** Écrit, puis ferme. Un échec est déjà affiché par write() : l'écran reste, avec ses réponses. */
  const close = async (job: (tx: Db) => Promise<void>, said?: string) => {
    setSaving(true);
    try {
      await write(job);
    } catch {
      return setSaving(false);
    }
    markWelcomed();
    back();
    if (said) toast(said);
  };
  const start = (which: 'result' | 'floor') =>
    void close((tx) => finish(tx, answers, plan!, which, today), `Cible : ${fmtKcal(plan![which]!.target.kcal)} par jour.`);

  return (
    <Frame
      {...QUESTIONS[name]}
      step={step}
      count={STEPS.length}
      onBack={step ? () => go(step - 1) : undefined}
      onSkip={() => !saving && void close((tx) => keepBody(tx, given, today))}
      footer={
        name === 'plan' ? (
          <>
            <Button
              tone="primary"
              wide
              disabled={saving || !shown || !!problem(shown.target)}
              onPress={() => start(plan!.floor ? 'floor' : 'result')}
            >
              Commencer
            </Button>
            {plan?.floor && (
              <Button disabled={saving || !!problem(plan.result.target)} onPress={() => start('result')}>
                Garder {fmtKcal(plan.result.target.kcal)}
              </Button>
            )}
          </>
        ) : (
          <Button tone="primary" wide disabled={!canGoOn(name, answers, today)} onPress={() => go(step + 1)}>
            Continuer
          </Button>
        )
      }
    >
      {name === 'plan' ? <PlanView plan={plan} /> : <Question name={name} answers={answers} today={today} onAnswer={answer} />}
    </Frame>
  );
}

interface QuestionProps {
  name: Exclude<Step, 'plan'>;
  answers: Answers;
  today: string;
  onAnswer: (part: Partial<Answers>) => void;
}

function Question({ name, answers, today, onAnswer }: QuestionProps) {
  const kg = (x: number | null) => (x === null ? null : roundTo(x, 1));
  switch (name) {
    case 'hello':
      return (
        <ul className={styles.features}>
          <Feature icon="camera" title="Note en quelques secondes">
            Une recherche, un code-barres, une photo ou une phrase.
          </Feature>
          <Feature icon="flame" title="Vois ce qu’il te reste">
            Calories, protéines, glucides et lipides du jour.
          </Feature>
          <Feature icon="progress" title="Suis ton poids">
            Ta courbe et ton journal restent sur ton iPhone.
          </Feature>
        </ul>
      );
    case 'sex':
      return <Options label="Sexe" options={SEXES} value={answers.sex} onChange={(sex) => onAnswer({ sex })} />;
    case 'birth':
      return (
        <Panel>
          <input
            type="date"
            className={styles.date}
            aria-label="Date de naissance"
            max={today}
            value={answers.birth ?? ''}
            onChange={({ target }) => onAnswer({ birth: target.value || null })}
          />
          <Bounds value={answers.birth ? ageOn(answers.birth, today) : null} limits={BODY_LIMITS.age} unit="ans" />
        </Panel>
      );
    case 'size':
      return (
        <div className={styles.fields}>
          <BigNumberField
            label="Taille"
            unit="cm"
            decimals={0}
            limits={BODY_LIMITS.height}
            value={answers.height}
            onChange={(height) => onAnswer({ height })}
          />
          <BigNumberField
            label="Poids"
            unit="kg"
            decimals={1}
            limits={BODY_LIMITS.kg}
            value={answers.kg}
            onChange={(x) => onAnswer({ kg: kg(x) })}
          />
        </div>
      );
    case 'day':
      return <Options label="Journée" options={HOURS} value={answers.day} onChange={(day) => onAnswer({ day })} />;
    case 'sport':
      return (
        <>
          <Options
            label="Séances par semaine"
            tiles
            options={SESSIONS}
            value={answers.sessions}
            onChange={(sessions) => onAnswer({ sessions })}
          />
          <p className={styles.note}>
            Une séance compte pour une heure de musculation modérée. Le sport et sa durée se précisent ensuite dans Cibles, « Estimer mes
            calories ».
          </p>
        </>
      );
    case 'goal':
      return <Options label="Objectif" options={AIMS} value={answers.goal} onChange={(goal) => onAnswer({ goal })} />;
    case 'weight':
      return (
        <BigNumberField
          label="Poids visé"
          unit="kg"
          decimals={1}
          limits={BODY_LIMITS.kg}
          value={answers.goalKg}
          onChange={(x) => onAnswer({ goalKg: kg(x) })}
        />
      );
  }
}

/** Le résultat. Sous le métabolisme de base, c'est lui qui est proposé, et la phrase dit pourquoi (C17). */
function PlanView({ plan }: { plan: Plan | null }) {
  const hasKey = useHasKey();
  if (!plan) return <p className={styles.after}>Il manque une réponse. Reviens en arrière pour la donner.</p>;
  const { result, floor } = plan;
  const { target, percents } = floor ?? result;
  const message = [floor && floorText(result.target.kcal, result.bmr), problem(target)].filter(Boolean).join(' ');
  return (
    <>
      <div className={styles.plan}>
        <p className={styles.kcal}>
          <strong>{fmt(target.kcal)}</strong> <span className={styles.help}>kcal par jour</span>
        </p>
        <StatRow>
          {MACROS.map(({ key, label }) => (
            <StatCard
              key={key}
              label={label}
              value={fmtGrams(target[key])}
              state={`${percents[key]}\u00a0%`}
              ratio={percents[key] / 100}
              tone={key}
              icon={key}
            />
          ))}
        </StatRow>
        {message && <p className={styles.note}>{message}</p>}
      </div>
      <p className={styles.after}>Tu pourras tout changer dans Cibles.</p>
      {!hasKey && (
        <List>
          <Row icon="key" title="Photo et phrase" detail="Elles demandent une clé, à ajouter dans Réglages." />
        </List>
      )}
      <p className={styles.note}>Calcul à 12 % près. Il ne remplace pas un avis médical.</p>
    </>
  );
}
