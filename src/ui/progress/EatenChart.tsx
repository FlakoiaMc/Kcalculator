import { useState } from 'react';
import type { Budget } from '../../core/budget.ts';
import { addDays, dayLong, dayTitle } from '../../core/day.ts';
import { fmt, fmtKcal, signed } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import { averages, type Averages, type DayFact, type Span } from '../../core/progress.ts';
import { cx } from '../kit/cx.ts';
import { Button, Icon, MACROS, Panel, Segments } from '../kit/index.ts';
import { openSheet, setDay } from '../nav.ts';
import { Chart, yOf } from './Chart.tsx';
import { kcalScale } from './scale.ts';
import { dayBars, split, weekBars, type Bar } from '../../core/trends.ts';
import { capital, daysText, eatenText, macroIn, shortDay, skippedText } from './words.ts';
import styles from './Progress.module.css';

const SPANS: { value: Span; label: string }[] = [
  { value: 7, label: '7\u00a0jours' },
  { value: 30, label: '30\u00a0jours' },
  { value: 90, label: '90\u00a0jours' },
];
/** De bas en haut. */
const STACK = ['fat', 'carbs', 'protein', 'rest'] as const;

/** Noter dans la journée d'aujourd'hui, quel que soit le jour resté sur l'accueil. */
function noteMeal(today: string) {
  setDay(today);
  openSheet({ name: 'add' });
}

interface EatenChartProps {
  span: Span;
  /** Ceux de la réponse, du plus ancien à hier. */
  days: readonly string[];
  facts: readonly DayFact[];
  budgets: ReadonlyMap<string, Budget | null>;
  average: Averages | null;
  today: string;
  onSpan: (span: Span) => void;
}

/** « Calories par jour » : la moyenne (S3), puis chaque jour face à son budget (S4). Au-dessus ou en dessous, mêmes couleurs. */
export function EatenChart({ span, days, facts, budgets, average, today, onSpan }: EatenChartProps) {
  const weekly = days.length > 30;
  const byDay = new Map(facts.map((fact) => [fact.day, fact]));
  const bars = weekly ? weekBars(facts, budgets, today) : dayBars(days, byDay, budgets);
  const before = averages(facts, days.length as Span, days[0]!);
  return (
    <Panel className={styles.block}>
      <h2 className={styles.title}>Calories par jour</h2>
      {average ? (
        <div>
          <p>
            <span className={styles.huge}>{fmt(average.kcal)}</span>
            <span className={styles.tiny}> kcal </span>
            <span className={cx(styles.tiny, styles.under)}>
              sur {daysText(average.days)}
              {average.skipped > 0 && `\u00a0; ${skippedText(average.skipped)}`}
            </span>
          </p>
          {before && (
            <p className={styles.delta}>
              <strong>{signed(round(average.kcal) - round(before.kcal))}{'\u00a0'}kcal</strong> face aux {daysText(days.length)} d'avant
            </p>
          )}
        </div>
      ) : (
        <p className={styles.quiet}>Aucun jour complet : {skippedText(days.length)}.</p>
      )}
      {bars.some(({ eaten }) => eaten) ? (
        <Bars key={days.length} {...{ bars, weekly, today }} />
      ) : (
        <Button onPress={() => noteMeal(today)}>Noter un repas</Button>
      )}
      <Segments label="Période des calories" options={SPANS} value={span} onChange={onSpan} />
    </Panel>
  );
}

function Bars({ bars, weekly, today }: { bars: readonly Bar[]; weekly: boolean; today: string }) {
  const [picked, pick] = useState<number | null>(null);
  const scale = kcalScale(bars.flatMap(({ kcal, budget }) => [kcal, budget]));
  const slot = 100 / bars.length;
  const shown = picked === null ? undefined : bars[picked];
  const nameOf = ({ day }: Bar, name = dayLong) => (weekly ? `semaine du ${shortDay(day, today)}` : name(day, today));
  const eatenIn = ({ eaten, day }: Bar) => {
    if (!weekly) return eatenText((eaten as DayFact | null) ?? undefined);
    return eaten ? fmtKcal(eaten.kcal) : `aucun jour complet, ${shortDay(day, today)}`;
  };
  const rests = bars.some(({ kcal, eaten }) => kcal && eaten && split(eaten).rest > 0.005);
  return (
    <div>
      <Chart
        scale={scale}
        marks={
          bars.length === 7
            ? bars.map(({ day }) => capital(dayLong(day, today))[0]!)
            : [shortDay(bars[0]!.day, today), shortDay(addDays(today, -1), today)]
        }
        onPoint={(x) => pick(x === null ? null : Math.min(Math.floor(x * bars.length), bars.length - 1))}
        bubble={
          shown && {
            x: (picked! + 0.5) * slot,
            content: (
              <>
                <strong>{eatenIn(shown)}</strong>
                <span>{nameOf(shown, dayTitle)}</span>
                {shown.budget !== null && <span>budget {fmtKcal(shown.budget)}</span>}
                {shown.eaten && <span>{MACROS.map(({ key, letter }) => `${letter}\u00a0${macroIn(shown.eaten, key)}`).join(' · ')}</span>}
              </>
            ),
          }
        }
        table={{
          caption: weekly ? 'Mangé et budget, semaine par semaine' : 'Mangé et budget, jour par jour',
          head: [weekly ? 'Semaine' : 'Jour', 'Mangé', 'Budget', ...MACROS.map(({ label }) => label)],
          rows: bars.map((bar) => [
            nameOf(bar),
            eatenIn(bar),
            bar.budget === null ? 'sans cible' : fmtKcal(bar.budget),
            ...MACROS.map(({ key }) => macroIn(bar.eaten, key)),
          ]),
        }}
      >
        {bars.map(({ day, kcal, partial, eaten }, i) => {
          if (!kcal || !eaten) return null;
          const shares = split(eaten);
          return (
            <div
              key={day}
              className={cx(styles.bar, partial && styles.partial, picked !== null && picked !== i && styles.dimmed)}
              style={{ left: `${i * slot}%`, width: `${slot}%`, height: `${100 - yOf(kcal, scale)}%` }}
            >
              {STACK.map((key) => shares[key] > 0.005 && <span key={key} className={styles[key]} style={{ flexGrow: shares[key] * 1000 }} />)}
            </div>
          );
        })}
        <svg className={styles.drawing}>
          {bars.map(({ day, budget }, i) => {
            // Un seul trait par palier : ses pointillés ne repartent pas à chaque jour.
            if (budget === null || bars[i - 1]?.budget === budget) return null;
            const next = bars.findIndex((bar, j) => j > i && bar.budget !== budget);
            const y = `${yOf(budget, scale)}%`;
            return <line key={day} className={styles.budget} x1={`${i * slot}%`} x2={`${(next < 0 ? bars.length : next) * slot}%`} y1={y} y2={y} />;
          })}
        </svg>
      </Chart>
      <ul className={styles.legend}>
        {MACROS.map(({ key, label }) => (
          <li key={key}>
            <span className={styles[`${key}Key`]} data-decor>
              <Icon name={key} size="1.05rem" />
            </span>
            {label}
          </li>
        ))}
        {rests && (
          <li>
            <span className={styles.restKey} aria-hidden="true" />
            Non réparti
          </li>
        )}
        {bars.some(({ partial, kcal }) => partial && kcal) && (
          <li>
            <span className={styles.partialKey} aria-hidden="true" />
            Jour incomplet
          </li>
        )}
        {bars.some(({ budget }) => budget !== null) && (
          <li>
            <span className={styles.budgetKey} aria-hidden="true" />
            Budget
          </li>
        )}
      </ul>
    </div>
  );
}
