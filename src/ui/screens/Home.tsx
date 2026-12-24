import { addDays, dayTitle } from '../../core/day.ts';
import { analysisOf, type AnalysisView } from '../../db/analysis.ts';
import type { Db } from '../../db/db.ts';
import { copyable, dayView } from '../../db/journal.ts';
import { readState } from '../../db/state.ts';
import { budgetOn } from '../../db/targets.ts';
import type { Mode } from '../home/amounts.ts';
import { copyMenu } from '../copy/menu.ts';
import { Journal } from '../home/Journal.tsx';
import { Summary } from '../home/Summary.tsx';
import { copyYesterday } from '../journal.ts';
import { Button, EmptyState, FloatingButton, IconButton, Page, WeekStrip } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { openSheet, setDay, useNav } from '../nav.ts';

async function readHome(db: Db, day: string, today: string) {
  const [view, budget, toCopy, display] = await Promise.all([
    dayView(db, day),
    budgetOn(db, day),
    copyable(db, addDays(day, -1)),
    readState<{ mode: Mode }>(db, 'display'),
  ]);
  const waiting = new Map<number, AnalysisView | null>();
  for (const { entry, lines } of view.entries) if (!lines.length) waiting.set(entry.id, await analysisOf(db, entry.id));
  return { ...view, waiting, today, budget, toCopy, mode: display?.mode ?? 'remaining' };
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
      <WeekStrip day={day} today={today} onPick={setDay} />
      <Summary {...home} />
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
    </Page>
  );
}
