import { BADGE_FAMILIES, BADGE_STEPS, badgesOf, latest, streakDays, type BadgeFamily, type BadgeView, type Progress } from '../core/badges.ts';
import { dayOf } from '../core/day.ts';
import { dayStatus, streak } from '../core/progress.ts';
import { budgetsOf, dayFacts } from './budget.ts';
import type { Db } from './db.ts';
import { notedDays } from './progress.ts';

/** `noted` : les jours notés jusqu'à `today`, dans l'ordre. */
const READS: Record<BadgeFamily, (db: Db, today: string, noted: readonly string[]) => Promise<Progress>> = {
  streak: async (_, today, noted) => ({ count: streak(noted, today).current, days: streakDays(noted, BADGE_STEPS.streak) }),
  meals: (db, today) => nth(db, 'meals', 'entry WHERE day <= ?', today),
  photos: (db, today) => nth(db, 'photos', 'entry WHERE photo_file IS NOT NULL AND day <= ?', today),
  budget: (db, today, noted) => inBudget(db, noted.filter((day) => day < today)),
  weighings: (db, today) => nth(db, 'weighings', 'weighing WHERE day <= ?', today),
  recipes,
  water,
};

async function readFamilies(db: Db, today: string, families: readonly BadgeFamily[]): Promise<BadgeView[]> {
  const noted = (await notedDays(db)).filter((day) => day <= today).sort();
  const read = await Promise.all(families.map(async (family) => [family, await READS[family](db, today, noted)] as const));
  return badgesOf(Object.fromEntries(read));
}

/** Tous les jalons, déduits de la base : rien n'est stocké, et un jour à venir ne compte pas. */
export const readBadges = (db: Db, today: string): Promise<BadgeView[]> => readFamilies(db, today, BADGE_FAMILIES);

/** Un jour ne compte dans le budget qu'une fois fini : ce jalon-là ne s'atteint pas le jour même. */
const SAME_DAY = BADGE_FAMILIES.filter((family) => family !== 'budget');

/** Le plus haut jalon atteint ce jour-là ; null : aucun. */
export async function badgeOn(db: Db, day: string): Promise<BadgeView | null> {
  return latest(await readFamilies(db, day, SAME_DAY)).find((badge) => badge.day === day) ?? null;
}

/** Le compte, et le jour du premier, du dixième… L'index par jour s'arrête à chacun, sans lire les lignes des repas. */
async function nth(db: Db, family: BadgeFamily, from: string, today: string): Promise<Progress> {
  const steps = BADGE_STEPS[family];
  const picks = steps.map((step, i) => `(SELECT day FROM ${from} ORDER BY day LIMIT 1 OFFSET ${step - 1}) AS d${i}`);
  const row = await db.get<Record<string, number | string | null>>(
    `SELECT (SELECT COUNT(*) FROM ${from}) AS n, ${picks.join(', ')}`,
    Array(steps.length + 1).fill(today),
  );
  return { count: Number(row!.n), days: steps.map((_, i) => row![`d${i}`] as string | null) };
}

/** Jours lus d'un coup : le dernier palier atteint, le reste du journal n'a plus rien à dire. */
const SLICE = 90;

/** Les jours finis et complets, de 90 à 110 % du budget (J24), du plus ancien au dernier palier. */
async function inBudget(db: Db, noted: readonly string[]): Promise<Progress> {
  const steps = BADGE_STEPS.budget;
  const good: string[] = [];
  for (let i = 0; i < noted.length && good.length < steps.at(-1)!; i += SLICE) {
    const days = noted.slice(i, i + SLICE);
    const [facts, budgets] = await Promise.all([dayFacts(db, days[0]!, days.at(-1)!), budgetsOf(db, days)]);
    for (const fact of facts) if (dayStatus(fact, budgets.get(fact.day)?.kcal ?? null) === 'good') good.push(fact.day);
  }
  return { count: good.length, days: steps.map((step) => good[step - 1] ?? null) };
}

async function recipes(db: Db): Promise<Progress> {
  const rows = await db.all<{ created_at: string }>('SELECT created_at FROM recipe ORDER BY created_at');
  // L'horodatage est en UTC, le jalon porte le jour de l'iPhone.
  return { count: rows.length, days: BADGE_STEPS.recipes.map((step) => (rows[step - 1] ? dayOf(new Date(rows[step - 1]!.created_at)) : null)) };
}

async function water(db: Db, today: string): Promise<Progress> {
  const rows = await db.all<{ day: string; ml: number }>('SELECT day, SUM(ml) OVER (ORDER BY day) AS ml FROM water WHERE day <= ? ORDER BY day', [today]);
  const days = BADGE_STEPS.water.map((litres) => rows.find(({ ml }) => ml >= 1000 * litres)?.day ?? null);
  return { count: (rows.at(-1)?.ml ?? 0) / 1000, days };
}
