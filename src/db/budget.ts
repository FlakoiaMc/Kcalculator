import { budgets, type Budget, type BudgetPeriod } from '../core/budget.ts';
import { addDays } from '../core/day.ts';
import { totals } from '../core/nutrition.ts';
import type { DayFact } from '../core/progress.ts';
import type { Db } from './db.ts';

/** Les jours notés, d'un jour à l'autre compris. */
export async function dayFacts(db: Db, from: string, to: string): Promise<DayFact[]> {
  return db.all<DayFact>(
    `SELECT t.*, (SELECT TOTAL(net_kcal) FROM workout w WHERE w.day = t.day) AS net_kcal
     FROM day_total t WHERE t.day BETWEEN ? AND ? ORDER BY t.day`,
    [from, to],
  );
}

/** Les cibles qui valent jusqu'à ce jour ; avant la première, la première. */
const periodsUntil = (db: Db, day: string) =>
  db.all<BudgetPeriod>(
    'SELECT * FROM target_period WHERE from_day <= MAX(?, (SELECT MIN(from_day) FROM target_period)) ORDER BY from_day',
    [day],
  );

/** Le dernier jour d'avant `from` où le report s'arrête : incomplet, ou suivi d'un jour vide. À défaut, le premier noté. */
async function chainStart(db: Db, from: string): Promise<string> {
  // L'index se lit à rebours et s'arrête au premier trouvé : jamais tout le journal.
  const row = await db.get<{ day: string | null }>(
    `SELECT COALESCE(
       (SELECT e.day FROM entry e
        WHERE e.day < ?1 AND (
          NOT EXISTS (SELECT 1 FROM entry_line l WHERE l.entry_id = e.id)
          OR EXISTS (SELECT 1 FROM entry_line l WHERE l.entry_id = e.id AND l.kcal IS NULL)
          OR (e.day < date(?1, '-1 day') AND NOT EXISTS (SELECT 1 FROM entry n WHERE n.day = date(e.day, '+1 day'))))
        ORDER BY e.day DESC LIMIT 1),
       (SELECT MIN(day) FROM entry)) AS day`,
    [from],
  );
  return row?.day && row.day < from ? row.day : from;
}

/** Le budget de chaque jour, sport et report compris (C20, C21), en quatre lectures au plus, quel que soit leur nombre. */
export async function budgetsOf(db: Db, days: readonly string[]): Promise<Map<string, Budget | null>> {
  if (!days.length) return new Map();
  const sorted = [...days].sort();
  let from = sorted[0]!;
  const to = sorted.at(-1)!;
  const periods = await periodsUntil(db, to);
  const rolls = periods.some((p) => p.rollover_cap);
  const current = Math.max(0, periods.findLastIndex((p) => p.from_day <= from));
  if (periods[current]?.rollover_cap) {
    const stop = await chainStart(db, from);
    // Le report éteint arrête aussi la chaîne : rien à lire avant la veille du jour où il s'est allumé.
    const off = periods.findLastIndex((p, i) => i < current && !p.rollover_cap);
    const lit = off < 0 ? stop : addDays(periods[off + 1]!.from_day, -1);
    from = stop > lit ? stop : lit;
  }
  const facts = rolls ? await dayFacts(db, from, to) : [];
  if (periods.some((p) => p.sport_mode === 'daily')) {
    const noted = new Set(facts.map((fact) => fact.day));
    const sport = await db.all<{ day: string; net_kcal: number }>(
      'SELECT day, TOTAL(net_kcal) AS net_kcal FROM workout WHERE day BETWEEN ? AND ? GROUP BY day',
      [from, to],
    );
    // Une séance compte même un jour où rien n'est encore mangé.
    for (const { day, net_kcal } of sport) {
      if (!noted.has(day)) facts.push({ ...totals([]), day, entries: 0, pending: 0, net_kcal });
    }
  }
  return budgets(days, facts, periods);
}
