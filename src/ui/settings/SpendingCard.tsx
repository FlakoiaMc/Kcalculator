import { useId, useState } from 'react';
import { useHasKey } from '../../ai/key.ts';
import { addDays, dayLong, dayTitle } from '../../core/day.ts';
import { fmt, plural } from '../../core/format.ts';
import { spendingDays, totalOf, usdText, type SpendingDay } from '../../core/pricing.ts';
import { hasSpent, spendingSince } from '../../db/spending.ts';
import { cx } from '../kit/cx.ts';
import { Icon, Panel, Segments } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import { Chart, yOf } from '../progress/Chart.tsx';
import progress from '../progress/Progress.module.css';
import { kcalScale, type Scale } from '../progress/scale.ts';
import { capital, daysText, shortDay } from '../progress/words.ts';
import ai from './AiSection.module.css';
import styles from './SpendingCard.module.css';

const SPANS = [7, 30, 90].map((value) => ({ value, label: `${value}\u00a0j` }));
/** Dans l'ordre où ils se disent : un, plusieurs. */
const PURPOSES: readonly [purpose: string, one: string, many: string][] = [
  ['photo', 'photo', 'photos'],
  ['check', 'vérification', 'vérifications'],
  ['text', 'phrase', 'phrases'],
  ['label', 'étiquette', 'étiquettes'],
  ['choice', 'choix dans la base', 'choix dans la base'],
  ['key', 'essai de la clé', 'essais de la clé'],
];

const callsText = (n: number) => (n ? `${fmt(n)}\u00a0${plural(n, 'appel')}` : 'aucun appel');
const purposesText = ({ byPurpose }: SpendingDay) =>
  PURPOSES.filter(([purpose]) => byPurpose[purpose])
    .map(([purpose, one, many]) => `${byPurpose[purpose]}\u00a0${byPurpose[purpose] === 1 ? one : many}`)
    .join(', ');

/** « Dépense Claude » (I19) : ce que les réponses ont coûté, jour par jour. */
export function SpendingCard() {
  const title = useId();
  const today = useNav((state) => state.today);
  const hasKey = useHasKey();
  const [span, setSpan] = useState(30);
  const read = useLive(async (db) => ({ any: await hasSpent(db), rows: await spendingSince(db, addDays(today, -89)) }), [today]);
  if (!read || (!read.any && !hasKey)) return null;
  const days = spendingDays(read.rows, span, today);
  const total = totalOf(days);
  const [, atLeast, amount] = /^(au moins )?(.*)$/.exec(usdText(total))!;
  return (
    <section aria-labelledby={title}>
      <Panel className={cx(progress.block, styles.card)}>
        <h2 id={title} className={progress.title}>
          Dépense Claude
        </h2>
        {read.any ? (
          <>
            <p>
              {atLeast && <span className={progress.tiny}>{atLeast}</span>}
              <span className={cx(progress.huge, styles.amount)}>{amount}</span>
              <span className={cx(progress.tiny, progress.under)}>
                sur {daysText(span)}, {callsText(total.calls)}
              </span>
            </p>
            {total.calls > 0 && <Bars key={span} days={days} today={today} />}
            <Segments label="Période de la dépense" options={SPANS} value={span} onChange={setSpan} />
            <p className={progress.tiny}>Compté par l'appli à chaque réponse. La facture d'Anthropic fait foi.</p>
            <a className={ai.go} href="https://platform.claude.com/spending/billing" target="_blank" rel="noreferrer">
              Voir la facture
              <Icon name="next" size={18} />
            </a>
          </>
        ) : (
          <p className={progress.quiet}>Rien encore{'\u00a0'}: chaque réponse de Claude s'ajoutera ici.</p>
        )}
      </Panel>
    </section>
  );
}

/** L'échelle des calories compte par pas d'au moins 100 : en centièmes, le plus petit pas est d'un centime, ou d'un dollar. */
function usdScale(days: readonly SpendingDay[]): { scale: Scale; perUsd: number } {
  const perUsd = Math.max(...days.map(({ usd }) => usd)) < 5 ? 100 : 1;
  const { min, max, ticks } = kcalScale([100, ...days.map(({ usd }) => usd * perUsd * 100)]);
  return { scale: { min, max: max / 100, ticks: ticks.map((tick) => tick / 100) }, perUsd };
}

function Bars({ days, today }: { days: readonly SpendingDay[]; today: string }) {
  const [picked, pick] = useState<number | null>(null);
  const { scale, perUsd } = usdScale(days);
  const slot = 100 / days.length;
  const shown = picked === null ? undefined : days[picked];
  return (
    <div>
      <p className={cx(progress.tiny, styles.unit)}>Par jour, en {perUsd === 100 ? 'centimes de dollar' : 'dollars'}</p>
      <Chart
        scale={scale}
        marks={days.length === 7 ? days.map(({ day }) => capital(dayLong(day, today))[0]!) : [shortDay(days[0]!.day, today), "aujourd'hui"]}
        onPoint={(x) => pick(x === null ? null : Math.min(Math.floor(x * days.length), days.length - 1))}
        below // au-dessus, elle couvrirait le total
        bubble={
          shown && {
            x: (picked! + 0.5) * slot,
            content: (
              <>
                <strong>{shown.calls ? usdText(shown) : 'Aucun appel'}</strong>
                <span>{dayTitle(shown.day, today)}</span>
                {shown.calls > 0 && <span>{callsText(shown.calls)}</span>}
                {shown.calls > 0 && <span>{purposesText(shown)}</span>}
              </>
            ),
          }
        }
        table={{
          caption: 'Dépense des jours avec un appel',
          head: ['Jour', 'Prix', 'Appels'],
          rows: days.filter(({ calls }) => calls).map((day) => [dayLong(day.day, today), usdText(day), `${day.calls} : ${purposesText(day)}`]),
        }}
      >
        {days.map((day, i) => {
          const place = { left: `${i * slot}%`, width: `${slot}%` };
          if (day.unknown === day.calls)
            return day.calls > 0 && (
              <span key={day.day} className={styles.unknown} style={place}>
                ?
              </span>
            );
          return (
            <div
              key={day.day}
              className={cx(progress.bar, styles.bar, days.length > 30 && styles.narrow, picked !== null && picked !== i && progress.dimmed)}
              style={{ ...place, height: `${100 - yOf(day.usd * perUsd, scale)}%` }}
            >
              <span className={styles.usd} />
            </div>
          );
        })}
      </Chart>
    </div>
  );
}
