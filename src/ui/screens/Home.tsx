import { addDays, dayTitle, weekOf } from '../../core/day.ts';
import { dayStatus } from '../../core/progress.ts';
import { analysisOf, type AnalysisView } from '../../db/analysis.ts';
import type { Db } from '../../db/db.ts';
import { copyable, dayView } from '../../db/journal.ts';
import { budgetsOf, dayFacts } from '../../db/progress.ts';
import { readState } from '../../db/state.ts';
import { targetOn } from '../../db/targets.ts';
import { waterOn } from '../../db/water.ts';
import { workoutsOn } from '../../db/workouts.ts';
import type { Mode } from '../home/amounts.ts';
import { copyMenu } from '../copy/menu.ts';
import { Journal } from '../home/Journal.tsx';
import { readProposal } from '../home/recalc.ts';
import { Proposal } from '../home/Proposal.tsx';
import { Sport } from '../home/Sport.tsx';
import { Summary } from '../home/Summary.tsx';
import { Water } from '../home/Water.tsx';
import { copyYesterday } from '../journal.ts';
import { Button, EmptyState, FloatingButton, IconButton, Page, WeekStrip } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { openSheet, setDay, useNav } from '../nav.ts';

async function readHome(db: Db, day: string, today: string) {
  // La semaine affichée et ses deux voisines : un balayage découvre des points déjà lus.
  const days = [-7, 0, 7].flatMap((shift) => weekOf(addDays(day, shift)));
  const [view, budgets, facts, target, workouts, water, proposal, toCopy, display] = await Promise.all([
    dayView(db, day),
    budgetsOf(db, days),
    dayFacts(db, days[0]!, days.at(-1)!),
    targetOn(db, day),
    workoutsOn(db, day),
    waterOn(db, day),
    day === today ? readProposal(db, today) : null,
    copyable(db, addDays(day, -1)),
    readState<{ mode: Mode }>(db, 'display'),
  ]);
  const waiting = new Map<number, AnalysisView | null>();
  for (const { entry, lines } of view.entries) if (!lines.length) waiting.set(entry.id, await analysisOf(db, entry.id));
  const statuses = new Map(
    days.map((date) => [date, dayStatus(facts.find((fact) => fact.day === date), budgets.get(date)?.kcal ?? null)]),
  );
  const extras = { target, workouts, water, proposal, statuses };
  return { ...view, ...extras, waiting, today, budget: budgets.get(day) ?? null, toCopy, mode: display?.mode ?? 'remaining' };
}

/** L'accueil (partie 6) : un jour, son reste, son journal. */
export function Home() {
  const { day, today } = useNav();
  const home = useLive((db) => readHome(db, day, today), [day, today]);
  if (!home) return null;
  const title = dayTitle(home.day, home.today);
  const actions = copyMenu(home.entries, title);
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
      floating={<FloatingButton label="Ajouter" onPress={() => openSheet({ name: 'add' })} />}
    >
      {/* Lui suit le doigt : un balayage part de la semaine demandée, même si la base n'a pas encore répondu. */}
      {/* Un jour pas encore lu, après un saut du calendrier, reste sans point plutôt que « rien noté ». */}
      <WeekStrip day={day} today={today} onPick={setDay} statusOf={(date) => home.statuses.get(date)} />
      <Summary {...home} />
      {home.proposal && <Proposal weighing={home.proposal} />}
      {home.entries.length ? (
        <Journal entries={home.entries} waiting={home.waiting} />
      ) : (
        <EmptyState text="Rien noté.">
          {home.toCopy > 0 && (
            <Button icon="copy" onPress={() => void copyYesterday(home.day)}>
              Copier d'hier
            </Button>
          )}
        </EmptyState>
      )}
      <Sport workouts={home.workouts} target={home.target} />
      <Water key={home.day} day={home.day} ml={home.water} />
    </Page>
  );
}
