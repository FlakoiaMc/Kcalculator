import { useEffect, useState } from 'react';
import { useHasKey } from '../../ai/key.ts';
import { GOALS } from '../../core/activities.ts';
import { dayOf } from '../../core/day.ts';
import { ageOn, BODY_LIMITS } from '../../core/estimate.ts';
import { fmt, fmtGrams, fmtKcal, signed } from '../../core/format.ts';
import { roundTo } from '../../core/numbers.ts';
import type { Db } from '../../db/db.ts';
import { NURSING_LOSS, NursingRows } from '../estimate/NursingRows.tsx';
import { ignoreDoubleTap } from '../kit/press.ts';
import { Button, List, MACROS, Panel, Row, StatCard, StatRow } from '../kit/index.ts';
import { useLayer } from '../layer.ts';
import { write } from '../live.ts';
import { push, useNav } from '../nav.ts';
import { signedPercent } from '../setups/GoalTile.tsx';
import { floorText } from '../targets/floor.ts';
import { problem } from '../targets/form.ts';
import { toast } from '../toast.ts';
import { answer, endWelcome, keepDraft, useWelcome } from '../welcome/answers.ts';
import { BigNumberField, Bounds, Demo, Fact, Options, SEX_SIGNS } from '../welcome/Fields.tsx';
import { Frame } from '../welcome/Frame.tsx';
import { canGoOn, DAYS, finish, fits, keepBody, planOf, STEPS, type Answers, type Plan, type Step } from '../welcome/plan.ts';
import styles from '../welcome/Welcome.module.css';

const QUESTIONS: Record<Step, { title: string; help?: string }> = {
  hello: { title: 'Bienvenue', help: 'Sept questions pour calculer tes calories. Tu peux passer à tout moment.' },
  sex: { title: 'Quel est ton sexe ?', help: 'Ton corps au repos ne dépense pas pareil.' },
  birth: { title: 'Quelle est ta date de naissance ?', help: 'La dépense change avec l’âge.' },
  size: { title: 'Ta taille et ton poids ?', help: 'Ce poids devient ta pesée du jour.' },
  day: { title: 'À quoi ressemble ta journée ?', help: 'Sans compter le sport.' },
  sport: { title: 'Combien de séances de sport par semaine ?', help: 'Facultatif.' },
  goal: { title: 'Quel est ton objectif ?', help: 'À droite, l’écart avec ce que tu dépenses.' },
  weight: { title: 'Quel poids vises-tu ?', help: 'Facultatif. Il se trace sur la courbe d’Analyse.' },
  plan: { title: 'Ton plan' },
};

const SEXES = [
  { value: 'male', label: 'Homme', sign: SEX_SIGNS.male },
  { value: 'female', label: 'Femme', sign: SEX_SIGNS.female },
] as const;
const HOURS = DAYS.map(({ id, label, hours }) => ({
  value: id,
  label,
  detail: `Assis ${fmt(hours.work)}\u00a0h, debout ${fmt(hours.domestic, 1)}\u00a0h, marche ${fmt(hours['walk-day'], 1)}\u00a0h`,
}));
const SESSIONS = [0, 1, 2, 3, 4, 5, 6, 7].map((value) => ({ value, label: String(value) }));
const AIMS = GOALS.map(({ id, label, delta }) => ({
  value: id,
  label,
  aside: signedPercent(delta),
}));

/** Une question du parcours du premier lancement ; la dernière est le plan. Rien n'y est obligatoire pour noter (partie 3, règle 7). */
export function WelcomeScreen({ step }: { step: number }) {
  const { top } = useLayer();
  const today = useNav((state) => state.today);
  const { known, given } = useWelcome();
  const [saving, setSaving] = useState(false);

  // Avancer ou revenir change la question à rouvrir (D4).
  useEffect(() => {
    if (top) keepDraft();
  }, [top]);
  if (!known) return null;

  const { sex, nursing, birth, height } = known.body;
  const answers: Answers = { sex, nursing: nursing ?? null, birth, height, kg: known.kg, goalKg: known.goalKg, ...given };
  const name = STEPS[step]!;
  const plan = name === 'plan' ? planOf(answers, known.body, known.week, today) : null;
  const shown = plan?.floor ?? plan?.result;

  // Le second toucher d'un double toucher tomberait sur le « Continuer » suivant, ou accepterait le plan sans l'avoir montré.
  const next = () => {
    ignoreDoubleTap();
    push({ name: 'welcome', step: step + 1 });
  };
  /** Écrit, puis ferme. Un échec est déjà affiché par write() : l'écran reste, avec ses réponses. */
  const close = async (job: (tx: Db, day: string) => Promise<void>, said?: string) => {
    setSaving(true);
    try {
      await write((tx) => job(tx, dayOf(new Date())));
    } catch {
      return setSaving(false);
    }
    ignoreDoubleTap();
    endWelcome();
    if (said) toast(said);
  };
  const start = (which: 'result' | 'floor') =>
    void close((tx, day) => finish(tx, given, plan!, which, day), `Cible : ${fmtKcal(plan![which]!.target.kcal)} par jour.`);

  return (
    <Frame
      {...QUESTIONS[name]}
      step={step}
      count={STEPS.length}
      onSkip={() => !saving && void close((tx, day) => keepBody(tx, useWelcome.getState().given, day))}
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
          <Button tone="primary" wide disabled={!canGoOn(name, answers, today)} onPress={next}>
            Continuer
          </Button>
        )
      }
    >
      {name === 'plan' ? <PlanView plan={plan} /> : <Question name={name} answers={answers} today={today} onAnswer={answer} />}
    </Frame>
  );
}

/** « −5 kg », « +2,5 kg ». */
const gap = (kg: number) => `${signed(roundTo(kg, 1), 1)}\u00a0kg`;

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
        <>
          <Demo />
          <List>
            <Row icon="camera" title="Note en quelques secondes" detail="Une recherche, un code-barres, une photo ou une phrase." />
            <Row icon="flame" title="Vois ce qu’il te reste" detail="Calories, protéines, glucides et lipides du jour." />
            <Row icon="progress" title="Suis ton poids" detail="Ta courbe et ton journal restent sur ton iPhone." />
          </List>
        </>
      );
    case 'sex':
      return (
        <div className={styles.fields}>
          <Options label="Sexe" layout="pair" options={SEXES} value={answers.sex} onChange={(sex) => onAnswer({ sex })} />
          {answers.sex === 'female' && <NursingRows nursing={answers.nursing ?? null} today={today} onChange={(nursing) => onAnswer({ nursing })} />}
        </div>
      );
    case 'birth':
      return (
        <div className={styles.fields}>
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
          {canGoOn('birth', answers, today) && <Fact value={`${ageOn(answers.birth!, today)}\u00a0ans`} label="aujourd’hui" />}
        </div>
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
            layout="tiles"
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
        <div className={styles.fields}>
          <BigNumberField
            label="Poids visé"
            unit="kg"
            decimals={1}
            limits={BODY_LIMITS.kg}
            value={answers.goalKg}
            onChange={(x) => onAnswer({ goalKg: kg(x) })}
          />
          {fits(answers.kg, BODY_LIMITS.kg) && (
            <div className={styles.facts}>
              <Fact value={`${fmt(answers.kg, 1)}\u00a0kg`} label="aujourd’hui" />
              {fits(answers.goalKg, BODY_LIMITS.kg) && <Fact value={gap(answers.goalKg - answers.kg)} label="d’écart" />}
            </div>
          )}
        </div>
      );
  }
}

/** Le résultat. Sous le métabolisme de base, c'est lui qui est proposé, et la phrase dit pourquoi (C17). */
function PlanView({ plan }: { plan: Plan | null }) {
  const hasKey = useHasKey();
  if (!plan) return <p className={styles.after}>Il manque une réponse. Reviens en arrière pour la donner.</p>;
  const { input, result, floor, fitted } = plan;
  const { target, percents } = floor ?? result;
  const losing = GOALS.find(({ id }) => id === input.goal)!.delta < 0;
  const message = [floor && floorText(result.target.kcal, result.rest), fitted, problem(target), result.milk > 0 && losing && NURSING_LOSS]
    .filter(Boolean)
    .join(' ');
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
          <Row icon="key" title="Photo, frigo et étiquette" detail="Claude les lit, avec une clé à ajouter dans Réglages." />
        </List>
      )}
      <p className={styles.note}>Calcul à 12 % près. Il ne remplace pas un avis médical.</p>
    </>
  );
}
