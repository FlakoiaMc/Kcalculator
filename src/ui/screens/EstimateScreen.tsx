import { useState } from 'react';
import type { GoalId } from '../../core/activities.ts';
import { dayOf } from '../../core/day.ts';
import {
  ageOn, atFloor, BODY_LIMITS, estimate, missing, type Body, type Estimate, type EstimateInput, type Week,
} from '../../core/estimate.ts';
import { fmt } from '../../core/format.ts';
import { monthsOn, NURSING_AGE } from '../../core/nursing.ts';
import { roundTo } from '../../core/numbers.ts';
import { lastWeighing, readBody, readWeek, writeBody, writeWeek } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { activeSetup, applyProposal, type Proposal } from '../../db/setups.ts';
import { clearState, readState, writeState } from '../../db/state.ts';
import { targetOn } from '../../db/targets.ts';
import { useDraft } from '../drafts.ts';
import { showError } from '../errors.ts';
import { BodySection } from '../estimate/BodySection.tsx';
import { inRange } from '../estimate/Bounds.tsx';
import { goalOf, startChoice, type EstimatorChoice, type Kept } from '../estimate/choice.ts';
import styles from '../estimate/Estimate.module.css';
import { GoalSection } from '../estimate/GoalSection.tsx';
import { Result } from '../estimate/Result.tsx';
import { Steps } from '../estimate/Steps.tsx';
import { WeekSection } from '../estimate/WeekSection.tsx';
import { ActionRow, Button, List, Screen } from '../kit/index.ts';
import { currentDb, useLive, write } from '../live.ts';
import { back, push, useNav } from '../nav.ts';
import { floorText } from '../targets/floor.ts';
import { problem } from '../targets/form.ts';
import { toast } from '../toast.ts';

/** La saisie laissée par « Fermer » : un brouillon, lui, s'efface avec l'écran. */
const KEPT = 'estimator';

async function readAll(db: Db, today: string) {
  return {
    body: await readBody(db),
    week: await readWeek(db),
    weighed: await lastWeighing(db, today),
    active: await activeSetup(db),
    current: await targetOn(db, today),
    kept: await readState<Kept>(db, KEPT),
  };
}

/** Un corps complet quelconque : les heures de loisirs n'en dépendent pas, et s'affichent avant qu'il soit connu. */
const ANYONE: Body = { sex: 'male', birth: '1990-01-01', height: 175, body_fat: null, formula: 'mifflin' };

/** Ce qui peut s'écrire : une valeur hors bornes laisse en base celle d'avant (C10). */
function writable(next: Body, before: Body, today: string): Body {
  const { birth, height, body_fat, nursing } = next;
  const child = nursing?.birth;
  return {
    ...next,
    birth: birth === null || inRange(ageOn(birth, today), BODY_LIMITS.age) ? birth : before.birth,
    height: height === null || inRange(height, BODY_LIMITS.height) ? height : before.height,
    body_fat: body_fat === null || inRange(body_fat, BODY_LIMITS.body_fat) ? body_fat : before.body_fat,
    ...(child && !inRange(monthsOn(child, today), NURSING_AGE) && { nursing: { ...nursing, birth: before.nursing?.birth ?? null } }),
  };
}

interface EstimateScreenProps {
  /** L'objectif choisi dans Setups. */
  goal?: GoalId;
  /** « Utiliser » crée un setup. */
  forNew?: boolean;
  /** Recalcule le setup actif : la saisie laissée par « Fermer », peut-être d'un autre objectif, ne compte pas (C22). */
  fresh?: boolean;
}

/** L'estimation (C9 à C19). */
export function EstimateScreen({ goal, forNew, fresh }: EstimateScreenProps) {
  const today = useNav((state) => state.today);
  const found = useLive((db) => readAll(db, today), [today]);
  const [draft, setDraft] = useDraft<EstimatorChoice | null>('draft.estimator', null);
  const [typedBody, setTypedBody] = useState<Body>();
  const [typedWeek, setTypedWeek] = useState<Week>();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!found) return <Screen title="Estimation">{null}</Screen>;

  const choice = draft ?? startChoice(goal, fresh ? undefined : found.kept, found.active, today);
  const body = typedBody ?? found.body;
  const week = typedWeek ?? found.week;
  const kg = choice.kg === undefined ? (found.weighed?.kg ?? null) : choice.kg;

  const setChoice = (next: EstimatorChoice) => {
    setDraft(next);
    writeState(currentDb(), KEPT, { ...next, day: today } satisfies Kept).catch(showError);
  };
  const setBody = (next: Body) => {
    setTypedBody(next);
    setDraft(choice); // l'écran se rouvre là, même si rien d'autre n'a été touché (D4)
    void write((tx) => writeBody(tx, writable(next, found.body, today))).catch(() => {});
  };
  const setWeek = (next: Week) => {
    setTypedWeek(next);
    setDraft(choice);
    void write((tx) => writeWeek(tx, next)).catch(() => {});
  };

  const { delta, proteinPerKg, fatPerKg } = goalOf(choice.goal);
  const lacks = missing(body, kg, today);
  const complete = !lacks.length;
  const input: EstimateInput = {
    body: complete ? body : ANYONE,
    kg: complete ? kg! : 70,
    today,
    week,
    goal: choice.goal,
    proteinPerKg: choice.protein ?? proteinPerKg,
    fatPerKg: choice.fat ?? fatPerKg,
  };
  const result = estimate(input);
  const floor = result.belowBmr ? atFloor(input, result) : null;
  const shown = complete ? (floor ?? result) : null;

  const tooMany = result.tooManyHours > 1e-9;
  const blocked = (one: Estimate) => saving || !complete || tooMany || !!problem(one.target);
  const message = !complete
    ? `Il manque : ${lacks.join(', ')}.`
    : tooMany
      ? `Ta journée dépasse de ${fmt(Math.max(result.tooManyHours, 0.01), 2)}\u00a0h.`
      : [floor && floorText(result.target.kcal, result.rest), problem(shown!.target)].filter(Boolean).join(' ');

  const proposalOf = ({ target, bmr, milk, nap, dej }: Estimate): Proposal => ({
    target,
    goal: choice.goal,
    delta,
    sport_mode: 'included',
    trace: {
      ...{ day: today, kg: input.kg, bmr, nap, dej, floor: !!floor && target.kcal === floor.target.kcal },
      ...{ protein_per_kg: input.proteinPerKg, fat_per_kg: input.fatPerKg },
      ...(milk && { milk }),
    },
    setupId: forNew ? null : (found.active?.id ?? null),
    alreadyWeighed: choice.kg === undefined,
  });
  const use = async (one: Estimate) => {
    setSaving(true);
    try {
      await write(async (tx) => {
        // Le jour de l'horloge : minuit a pu passer écran ouvert, et hier ne change pas (C8). Pèse aussi (C10).
        await applyProposal(tx, proposalOf(one), one.target, dayOf(new Date()));
        await clearState(tx, KEPT);
      });
      back();
      toast(`Cible : ${fmt(one.target.kcal)}\u00a0kcal par jour.`);
    } catch {
      setSaving(false); // write() a déjà montré l'erreur ; la saisie reste
    }
  };

  return (
    <Screen
      title="Estimation"
      footer={
        <Result shown={shown} current={found.current} message={message}>
          <Button tone="quiet" onPress={back}>
            Fermer
          </Button>
          {/* Le cas C2 se règle dans Cibles ; une journée de plus de 24 h, ici seulement. */}
          <Button disabled={saving || !complete || tooMany} onPress={() => push({ name: 'targets', proposed: proposalOf(shown!) })}>
            Ajuster
          </Button>
          {complete && floor ? (
            <>
              <Button disabled={blocked(result)} onPress={() => void use(result)}>
                Garder {fmt(result.target.kcal)}
              </Button>
              <Button tone="primary" disabled={blocked(floor)} onPress={() => void use(floor)}>
                Utiliser {fmt(floor.target.kcal)}
              </Button>
            </>
          ) : (
            <Button tone="primary" disabled={blocked(result)} onPress={() => void use(result)}>
              Utiliser
            </Button>
          )}
        </Result>
      }
    >
      <BodySection
        body={body}
        kg={kg}
        today={today}
        onBody={setBody}
        onKg={(next) => setChoice({ ...choice, kg: next === null ? null : roundTo(next, 1) })}
      />
      <WeekSection week={week} leisure={result.leisure} onChange={setWeek} />
      <GoalSection choice={choice} nursing={result.milk > 0} onChange={setChoice} />
      <div className={styles.stack}>
        {complete && (
          <List>
            <ActionRow
              label={open ? 'Masquer le calcul' : 'Voir le calcul'}
              icon={open ? 'close' : 'down'}
              onPress={() => setOpen(!open)}
            />
          </List>
        )}
        {complete && open && <Steps input={input} result={result} shown={shown!} />}
        <p className={styles.help}>Calcul à 12 % près. Il ne remplace pas un avis médical.</p>
      </div>
    </Screen>
  );
}
