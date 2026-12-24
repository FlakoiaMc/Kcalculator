import { useState } from 'react';
import { fmt } from '../../core/format.ts';
import { averages, bmi, streak, type Span } from '../../core/progress.ts';
import { readBody } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { budgetsOf, dayFacts, weighings } from '../../db/progress.ts';
import { readState } from '../../db/state.ts';
import { Card, List, Page, Row, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { push, useNav } from '../nav.ts';
import { AverageSection } from '../progress/AverageSection.tsx';
import { EatenChart } from '../progress/EatenChart.tsx';
import { WeightSection } from '../progress/WeightSection.tsx';
import { GOAL } from '../progress/weight.ts';
import { daysText, spanDays } from '../progress/words.ts';
import styles from '../progress/Progress.module.css';

/** Avant toute entrée possible : la série et le total portent sur tout le journal (S5). */
const ALWAYS = '2000-01-01';

async function readProgress(db: Db, span: Span, today: string) {
  const days = spanDays(span, today);
  const [facts, budgets, weights, goal, body] = await Promise.all([
    dayFacts(db, ALWAYS, today),
    budgetsOf(db, days),
    weighings(db),
    readState<number>(db, GOAL),
    readBody(db),
  ]);
  return { span, today, days, facts, budgets, weights, goal: goal ?? null, height: body.height };
}

/** Progrès (S1 à S5). Il informe, sans juger ni conseiller. */
export function Progress() {
  const today = useNav((state) => state.today);
  const [span, setSpan] = useState<Span>(7);
  const read = useLive((db) => readProgress(db, span, today), [span, today]);
  if (!read) return null;
  const { days, facts, budgets, weights, goal, height } = read;
  const { current, noted } = streak(facts.map(({ day }) => day), read.today);
  const byDay = new Map(facts.map((fact) => [fact.day, fact]));
  const kg = weights.at(-1)?.kg;
  const missing = [height === null && 'taille', kg === undefined && 'poids'].filter(Boolean).join(', ');
  return (
    <Page title="Progrès">
      <WeightSection list={weights} goal={goal} today={read.today} />
      <AverageSection span={span} average={averages(facts, read.span, read.today)} onSpan={setSpan} />
      <Section title="Mangé contre budget">
        {days.some((day) => byDay.has(day)) ? (
          <EatenChart days={days} facts={byDay} budgets={budgets} today={read.today} />
        ) : (
          <Card>
            <p className={styles.quiet}>Rien noté sur ces {daysText(days.length)}.</p>
          </Card>
        )}
      </Section>
      <Section title="Jours notés">
        <List>
          <Row title="D'affilée" value={daysText(current)} />
          <Row title="En tout" value={daysText(noted)} />
        </List>
      </Section>
      <List>
        {missing ? (
          <Row title="IMC" value="?" detail={`Il manque : ${missing}.`} onPress={() => push({ name: 'estimate' })} />
        ) : (
          <Row title="IMC" value={fmt(bmi(kg!, height!), 1)} />
        )}
      </List>
    </Page>
  );
}
