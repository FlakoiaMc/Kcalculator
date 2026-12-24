import { carbsFor } from '../core/targets.ts';
import type { Target } from '../core/types.ts';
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

/** Le budget d'un jour : `kcal` = `base` + `sport` + `report`. */
export interface DayBudget extends Target {
  base: number;
  sport: number;
  report: number;
}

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
  const target = await targetOn(db, day);
  if (!target) return null;
  const { kcal: base, protein, fat } = target;
  const sport = 0; // étape 8 (C20)
  const report = 0; // étape 8 (C21)
  const kcal = base + sport + report;
  return { base, sport, report, kcal, protein, carbs: carbsFor(kcal, protein, fat), fat }; // C5
}

/** Écrit le setup « Mes cibles » et la ligne du jour, jamais une ligne passée (C4). */
export async function saveTargets(db: Db, { kcal, protein, carbs, fat }: Target, today: string): Promise<void> {
  await db.tx(async (tx) => {
    await tx.run(
      `INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES ('Mes cibles', ?, ?, ?, ?)
       ON CONFLICT (name) DO UPDATE SET kcal = excluded.kcal, protein = excluded.protein, carbs = excluded.carbs,
         fat = excluded.fat, updated_at = excluded.updated_at`,
      [kcal, protein, carbs, fat],
    );
    // Le plafond du report n'appartient à aucun setup : il passe de la dernière ligne à la nouvelle.
    await tx.run(
      `INSERT OR REPLACE INTO target_period
         (from_day, setup_id, setup_name, kcal, protein, carbs, fat, sport_mode, delta, rollover_cap)
       SELECT ?, id, name, kcal, protein, carbs, fat, sport_mode, delta,
              COALESCE((SELECT rollover_cap FROM target_period ORDER BY from_day DESC LIMIT 1), 0)
       FROM setup WHERE name = 'Mes cibles'`,
      [today],
    );
  });
}
