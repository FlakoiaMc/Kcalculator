import type { Budget } from '../core/budget.ts';
import type { SportMode } from '../core/estimate.ts';
import type { Target } from '../core/types.ts';
import { budgetsOf } from './budget.ts';
import type { Db } from './db.ts';

/** La cible d'une période, figée (table target_period) : un setup modifié ou supprimé ne la change pas. */
export interface TargetPeriod extends Target {
  from_day: string;
  setup_id: number | null;
  setup_name: string;
  sport_mode: 'included' | 'daily';
  delta: number;
  rollover_cap: number;
}

export type DayBudget = Budget;

/** La dernière cible commencée ce jour-là ; avant la première, la première. */
export async function targetOn(db: Db, day: string): Promise<TargetPeriod | null> {
  const period = await db.get<TargetPeriod>(
    `SELECT * FROM target_period WHERE from_day = COALESCE(
       (SELECT MAX(from_day) FROM target_period WHERE from_day <= ?), (SELECT MIN(from_day) FROM target_period))`,
    [day],
  );
  return period ?? null;
}

export async function budgetOn(db: Db, day: string): Promise<DayBudget | null> {
  return (await budgetsOf(db, [day])).get(day)!;
}

/** Le setup actif : celui de la dernière target_period. null : aucune cible, ou setup effacé hors de l'appli. */
export async function activeSetupId(db: Db): Promise<number | null> {
  const row = await db.get<{ setup_id: number | null }>('SELECT setup_id FROM target_period ORDER BY from_day DESC LIMIT 1');
  return row?.setup_id ?? null;
}

/** Fige le setup dans la ligne d'aujourd'hui, qui le rend actif. Jamais une ligne passée (C4, C8). */
export async function startSetup(db: Db, id: number, today: string): Promise<void> {
  // Le plafond du report n'appartient à aucun setup : il passe de la dernière ligne à la nouvelle.
  const { changes } = await db.run(
    `INSERT OR REPLACE INTO target_period
       (from_day, setup_id, setup_name, kcal, protein, carbs, fat, sport_mode, delta, rollover_cap)
     SELECT ?, id, name, kcal, protein, carbs, fat, sport_mode, delta,
            COALESCE((SELECT rollover_cap FROM target_period ORDER BY from_day DESC LIMIT 1), 0)
     FROM setup WHERE id = ?`,
    [today, id],
  );
  if (!changes) throw new Error(`Setup introuvable : ${id}`);
}

/** Modifie le setup actif, ou crée « Mes cibles », et écrit la ligne du jour (C4, C8). */
export async function saveTargets(db: Db, { kcal, protein, carbs, fat }: Target, today: string): Promise<void> {
  await db.tx(async (tx) => {
    let id = await activeSetupId(tx);
    if (id === null) {
      await tx.run(
        `INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES ('Mes cibles', ?, ?, ?, ?)
         ON CONFLICT (name) DO UPDATE SET kcal = excluded.kcal, protein = excluded.protein, carbs = excluded.carbs,
           fat = excluded.fat, updated_at = excluded.updated_at`,
        [kcal, protein, carbs, fat],
      );
      id = (await tx.get<{ id: number }>("SELECT id FROM setup WHERE name = 'Mes cibles'"))!.id;
    } else {
      // Un setup estimé changé à la main devient 'adjusted' et garde sa trace.
      await tx.run(
        `UPDATE setup SET kcal = ?1, protein = ?2, carbs = ?3, fat = ?4, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now'),
           origin = CASE WHEN origin = 'estimated' AND (kcal, protein, carbs, fat) <> (?1, ?2, ?3, ?4)
                         THEN 'adjusted' ELSE origin END
         WHERE id = ?5`,
        [kcal, protein, carbs, fat, id],
      );
    }
    await startSetup(tx, id, today);
  });
}

/** Bornes du plafond (C21). */
export const ROLLOVER_LIMITS = { min: 50, max: 500, usual: 200 };

/** Le report vaut dès aujourd'hui, et zéro l'éteint. Le passé garde son plafond (C21). */
export async function setRollover(db: Db, cap: number, today: string): Promise<void> {
  const { min, max } = ROLLOVER_LIMITS;
  if (cap !== 0 && !(Number.isInteger(cap) && cap >= min && cap <= max)) throw new Error(`Plafond hors bornes : ${cap}`);
  await db.tx(async (tx) => {
    const target = await targetOn(tx, today);
    if (!target) throw new Error('Pas de report sans cible.');
    await tx.run(
      `INSERT INTO target_period
         (from_day, setup_id, setup_name, kcal, protein, carbs, fat, sport_mode, delta, rollover_cap)
       SELECT ?1, setup_id, setup_name, kcal, protein, carbs, fat, sport_mode, delta, ?2 FROM target_period WHERE from_day = ?3
       ON CONFLICT (from_day) DO UPDATE SET rollover_cap = excluded.rollover_cap`,
      [today, cap, target.from_day],
    );
  });
}

/** « Ma cible contient déjà mon sport », par setup ; dès aujourd'hui pour l'actif (C20). */
export async function setSportMode(db: Db, setupId: number, mode: SportMode, today: string): Promise<void> {
  await db.tx(async (tx) => {
    const { changes } = await tx.run(
      "UPDATE setup SET sport_mode = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?",
      [mode, setupId],
    );
    if (!changes) throw new Error(`Setup introuvable : ${setupId}`);
    if ((await activeSetupId(tx)) === setupId) await startSetup(tx, setupId, today);
  });
}
