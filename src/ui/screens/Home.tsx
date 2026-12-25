import { addDays, dayTitle, weekOf } from '../../core/day.ts';
import { dayStatus } from '../../core/progress.ts';
import { analysisOf, type AnalysisView } from '../../db/analysis.ts';
import type { Db } from '../../db/db.ts';
import { copyable, dayView } from '../../db/journal.ts';
import { budgetsOf, dayFacts } from '../../db/progress.ts';
import { readState } from '../../db/state.ts';
import { AddButton } from '../AddButton.tsx';
import { copyMenu } from '../copy/menu.ts';
import type { Mode } from '../home/amounts.ts';
import styles from '../home/Home.module.css';
import { Journal } from '../home/Journal.tsx';
import { Nutrients } from '../home/Nutrients.tsx';
import { readProposal } from '../home/recalc.ts';
import { Proposal } from '../home/Proposal.tsx';
import { Summary } from '../home/Summary.tsx';
import { copyYesterday } from '../journal.ts';
import { Button, cx, IconButton, Page, Pages, Panel, WeekStrip, type DayRing } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { openSheet, setDay, useNav } from '../nav.ts';
import { ScoreCard } from '../score/ScoreCard.tsx';

async function readHome(db: Db, day: string, today: string) {
  // La semaine affichée et ses deux voisines : un balayage découvre des anneaux déjà lus.
  const days = [-7, 0, 7].flatMap((shift) => weekOf(addDays(day, shift)));
  const [view, budgets, facts, proposal, toCopy, display] = await Promise.all([
    dayView(db, day),
    budgetsOf(db, days),
    dayFacts(db, days[0]!, days.at(-1)!),
    day === today ? readProposal(db, today) : null,
    copyable(db, addDays(day, -1)),
    readState<{ mode: Mode }>(db, 'display'),
  ]);
  const waiting = new Map<number, AnalysisView | null>();
  for (const { entry, lines } of view.entries) if (!lines.length) waiting.set(entry.id, await analysisOf(db, entry.id));
  const rings = new Map(
    days.map((date): [string, DayRing] => {
      const fact = facts.find((one) => one.day === date);
      const budget = budgets.get(date)?.kcal ?? null;
      return [date, { status: dayStatus(fact, budget), ratio: budget ? (fact?.kcal ?? 0) / budget : 0 }];
    }),
  );
  return { ...view, proposal, rings, waiting, today, budget: budgets.get(day) ?? null, toCopy, mode: display?.mode ?? 'remaining' };
}

/** L'accueil (partie 6) : un jour, son reste, son journal. */
export function Home() {
  const { day, today } = useNav();
  const home = useLive((db) => readHome(db, day, today), [day, today]);
  if (!home) return null;
  const title = dayTitle(home.day, home.today);
  const actions = copyMenu(home.entries, title);
  const filled = home.entries.filter((entry) => entry.lines.length);
  const lines = filled.reduce((sum, entry) => sum + entry.lines.length, 0);
  return (
    <Page
      // Le jour de la réponse, comme tout le reste : jamais le titre d'un jour sur les repas d'un autre.
      title={title}
      onTitle={() => openSheet({ name: 'calendar', day, pick: setDay })}
      action={
        actions.length > 0 && (
          <IconButton label={`Plus : ${title}`} icon="more" onPress={() => openSheet({ name: 'menu', title, actions })} />
        )
      }
      floating={<AddButton />}
    >
      {/* Lui suit le doigt : un balayage part de la semaine demandée, même si la base n'a pas encore répondu. */}
      {/* Un jour pas encore lu, après un saut du calendrier, reste sans anneau plutôt que « rien noté ». */}
      <WeekStrip day={day} today={today} onPick={setDay} ringOf={(date) => home.rings.get(date)} />
      <Pages labels={['Calories et macros', 'Fibres, sucres et sel']}>
        <Summary {...home} />
        <>
          <Nutrients total={home.total} lines={lines} pending={home.entries.length - filled.length} />
          <ScoreCard day={home.day} total={home.total} budget={home.budget} pending={home.entries.length - filled.length} />
        </>
      </Pages>
      {home.proposal && <Proposal weighing={home.proposal} />}
      {home.entries.length ? (
        <Journal entries={home.entries} waiting={home.waiting} />
      ) : (
        <Panel className={styles.empty}>
          <span className={styles.plates} aria-hidden="true" data-decor>
            <span>🥗</span>
            <span>🥐</span>
            <span>🍎</span>
          </span>
          <div className={styles.invite}>
            <p>Rien noté.</p>
            <p className={styles.caption}>Une photo, un code-barres ou un mot suffit.</p>
          </div>
          <div className={cx(styles.choices, styles.start)}>
            <Button onPress={() => openSheet({ name: 'add' })}>Noter un repas</Button>
            {home.toCopy > 0 && (
              <Button icon="copy" onPress={() => void copyYesterday(home.day)}>
                Copier d'hier
              </Button>
            )}
          </div>
        </Panel>
      )}
    </Page>
  );
}
