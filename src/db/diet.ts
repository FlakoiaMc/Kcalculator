import { addDays } from '../core/day.ts';
import type { Eaten, Period } from '../core/diet.ts';
import { entryName } from '../core/entryName.ts';
import { counts, type DayFact, type Span } from '../core/progress.ts';
import { dayFacts } from './budget.ts';
import type { Db } from './db.ts';
import type { Picture } from './journal.ts';

/** Ce que lit « Assiette » (S18 à S22) : les `span` derniers jours finis, et autant d'avant, à qui ils se comparent. */
export interface Diet {
  now: Period;
  before: Period;
  /** Les jours notés des deux périodes, complets ou non, pour la moyenne et le diagramme (S3, S4). */
  facts: DayFact[];
}

export async function dietOf(db: Db, span: Span, today: string): Promise<Diet> {
  const from = addDays(today, -2 * span);
  const to = addDays(today, -1);
  const [facts, eaten] = await Promise.all([
    dayFacts(db, from, to),
    // Dans ma part (J3) ; un ancien goûter est dans Midi (J6) ; la famille est celle de la fiche d'aujourd'hui (S17). 1 ml vaut 1 g.
    db.all<Eaten>(
      `SELECT e.day, IIF(e.meal = 'snack', 'lunch', e.meal) AS section, f.family,
              IIF(l.basis = 'piece', NULL, e.portions * l.quantity * l.unit_amount) AS grams,
              e.portions * l.factor * l.kcal AS kcal, e.portions * l.factor * l.protein AS protein, e.portions * l.factor * l.fat AS fat
       FROM entry e JOIN entry_line l ON l.entry_id = e.id LEFT JOIN food f ON f.id = l.food_id
       WHERE e.day BETWEEN ? AND ?`,
      [from, to],
    ),
  ]);
  const period = (first: string, end: string): Period => {
    const inside = ({ day }: { day: string }) => day >= first && day < end;
    return { span, days: facts.filter((fact) => inside(fact) && counts(fact)).map(({ day }) => day), eaten: eaten.filter(inside) };
  };
  const start = addDays(today, -span);
  return { now: period(start, today), before: period(from, start), facts };
}

/** Un repas pas détaillé : une ligne sans famille, ou un plat noté d'un bloc. */
export interface VagueMeal {
  id: number;
  day: string;
  time: string;
  title: string;
}

/** Ceux de ces jours, le plus lourd en calories pas détaillées d'abord : c'est lui qui change le plus l'analyse (S18). */
export async function vagueMeals(db: Db, days: readonly string[]): Promise<VagueMeal[]> {
  const rows = await db.all<Omit<VagueMeal, 'title'> & { name: string; lines: string }>(
    `SELECT e.id, e.day, e.time, e.name,
            (SELECT json_group_array(name) FROM (SELECT name FROM entry_line WHERE entry_id = e.id ORDER BY position, id)) AS lines
     FROM entry e JOIN entry_line l ON l.entry_id = e.id LEFT JOIN food f ON f.id = l.food_id
     WHERE e.day IN (SELECT value FROM json_each(?)) AND COALESCE(f.family, 'dish') = 'dish'
     GROUP BY e.id ORDER BY e.portions * TOTAL(l.factor * l.kcal) DESC, e.day DESC, e.time DESC`,
    [JSON.stringify(days)],
  );
  return rows.map(({ name, lines, ...meal }) => ({ ...meal, title: entryName(name, JSON.parse(lines) as string[]) }));
}

/** Le dernier repas de la période qui a une photo : la sienne, ou celle de sa recette. null : aucun. */
export async function lastPlate(db: Db, span: Span, today: string): Promise<Omit<Picture, 'pack'> | null> {
  const found = await db.get<Omit<Picture, 'pack'>>(
    `SELECT COALESCE(e.photo_file, r.photo_file) AS photo,
            IIF(e.from_recipe LIKE 'mealdb:%', e.from_recipe, IIF(r.source = 'mealdb', 'mealdb:' || r.source_ref, NULL)) AS dish
     FROM entry e LEFT JOIN recipe r ON e.from_recipe = 'recipe:' || r.id
     WHERE e.day >= ? AND e.day < ? AND (photo IS NOT NULL OR dish IS NOT NULL)
     ORDER BY e.day DESC, e.time DESC, e.id DESC LIMIT 1`,
    [addDays(today, -span), today],
  );
  return found ?? null;
}
