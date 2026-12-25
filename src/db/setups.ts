import { GOALS, type GoalId } from '../core/activities.ts';
import type { SportMode } from '../core/estimate.ts';
import { fold } from '../core/search.ts';
import type { Target } from '../core/types.ts';
import { weigh } from './body.ts';
import type { Db } from './db.ts';
import { activeSetupId, startSetup } from './targets.ts';

/** Un setup : une cible nommée, réutilisable (table setup). */
export interface Setup extends Target {
  id: number;
  name: string;
  goal: GoalId | null;
  sport_mode: SportMode;
  delta: number;
  origin: 'manual' | 'estimated' | 'adjusted';
  estimate: Trace | null;
}

/** La trace du calcul gardée avec un setup estimé (C18). */
export interface Trace {
  day: string;
  kg: number;
  bmr: number;
  nap: number;
  dej: number;
  /** Ce que demandait le lait ce jour-là (C25) ; absent : elle n'allaitait pas. */
  milk?: number;
  protein_per_kg: number;
  fat_per_kg: number;
  floor: boolean;
}

/** Ce que l'estimation propose, avant accord. `setupId` : le setup à remplir ; null : en créer un au nom de l'objectif. */
export interface Proposal {
  target: Target;
  goal: GoalId;
  delta: number;
  sport_mode: SportMode;
  trace: Trace;
  setupId: number | null;
  /** Le poids vient de la dernière pesée : personne ne l'a tapé, il n'y a rien à peser. */
  alreadyWeighed?: boolean;
}

const COLUMNS = 'id, name, goal, kcal, protein, carbs, fat, sport_mode, delta, origin, estimate';
type SetupRow = Omit<Setup, 'estimate'> & { estimate: string | null };

const fromRow = (row: SetupRow): Setup => ({ ...row, estimate: row.estimate === null ? null : JSON.parse(row.estimate) });

const byName = new Intl.Collator('fr', { numeric: true });

/** L'actif en tête, puis par nom. */
export async function listSetups(db: Db): Promise<Setup[]> {
  const active = await activeSetupId(db);
  const setups = (await db.all<SetupRow>(`SELECT ${COLUMNS} FROM setup`)).map(fromRow);
  return setups.sort((a, b) => Number(b.id === active) - Number(a.id === active) || byName.compare(a.name, b.name));
}

/** Celui de la dernière target_period. */
export async function activeSetup(db: Db): Promise<Setup | null> {
  const row = await db.get<SetupRow>(`SELECT ${COLUMNS} FROM setup WHERE id = ?`, [await activeSetupId(db)]);
  return row ? fromRow(row) : null;
}

const keyOf = (name: string) => fold(name.trim());

/** « Ce nom est déjà pris. » se compare sans accents ni casse (C7). */
export async function isNameTaken(db: Db, name: string, exceptId?: number): Promise<boolean> {
  const setups = await db.all<{ id: number; name: string }>('SELECT id, name FROM setup');
  return setups.some((setup) => setup.id !== exceptId && keyOf(setup.name) === keyOf(name));
}

/** « Sèche 2 » si « Sèche » est pris, « Sèche 3 » si « Sèche 2 » l'est aussi (C7). */
export async function freeName(db: Db, name: string): Promise<string> {
  const wanted = name.trim();
  if (!(await isNameTaken(db, wanted))) return wanted;
  const base = wanted.replace(/ \d{1,2}$/, ''); // la copie de « Sèche 2 » est « Sèche 3 », pas « Sèche 2 2 »
  let n = 2;
  while (await isNameTaken(db, `${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Rend le nouveau setup, inactif. */
export async function duplicateSetup(db: Db, id: number): Promise<number> {
  return db.tx(async (tx) => {
    const source = await tx.get<{ name: string }>('SELECT name FROM setup WHERE id = ?', [id]);
    if (!source) throw new Error(`Setup introuvable : ${id}`);
    const { lastId } = await tx.run(
      `INSERT INTO setup (name, goal, kcal, protein, carbs, fat, sport_mode, delta, origin, estimate)
       SELECT ?, goal, kcal, protein, carbs, fat, sport_mode, delta, origin, estimate FROM setup WHERE id = ?`,
      [await freeName(tx, source.name), id],
    );
    return lastId;
  });
}

/** Les cibles déjà commencées gardent l'ancien nom : elles sont figées. */
export async function renameSetup(db: Db, id: number, name: string): Promise<void> {
  await db.tx(async (tx) => {
    if (await isNameTaken(tx, name, id)) throw new Error('Ce nom est déjà pris.');
    await tx.run("UPDATE setup SET name = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?", [
      name.trim(),
      id,
    ]);
  });
}

/** Jamais l'actif ; les jours passés gardent leur cible (C7, C8). */
export async function deleteSetup(db: Db, id: number): Promise<void> {
  await db.tx(async (tx) => {
    if ((await activeSetupId(tx)) === id) throw new Error('Le setup actif ne se supprime pas.');
    await tx.run('DELETE FROM setup WHERE id = ?', [id]);
  });
}

/** Vaut dès aujourd'hui (C8). */
export async function activateSetup(db: Db, id: number, today: string): Promise<void> {
  await startSetup(db, id, today);
}

/** « Utiliser » et « Ajuster » (C18). `target` différente de la proposition : le setup est 'adjusted'. L'active. */
export async function applyProposal(db: Db, proposal: Proposal, target: Target, today: string): Promise<number> {
  const { goal, delta, sport_mode, trace, setupId, alreadyWeighed } = proposal;
  const same = (['kcal', 'protein', 'carbs', 'fat'] as const).every((key) => target[key] === proposal.target[key]);
  const values = [
    ...[goal, target.kcal, target.protein, target.carbs, target.fat, sport_mode, delta],
    ...[same ? 'estimated' : 'adjusted', JSON.stringify(trace)],
  ];
  return db.tx(async (tx) => {
    let id = setupId;
    if (id === null) {
      const name = await freeName(tx, GOALS.find((g) => g.id === goal)!.label);
      const { lastId } = await tx.run(
        `INSERT INTO setup (goal, kcal, protein, carbs, fat, sport_mode, delta, origin, estimate, name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...values, name],
      );
      id = lastId;
    } else {
      await tx.run(
        `UPDATE setup SET goal = ?, kcal = ?, protein = ?, carbs = ?, fat = ?, sport_mode = ?, delta = ?, origin = ?,
           estimate = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`,
        [...values, id],
      );
    }
    await startSetup(tx, id, today);
    if (!alreadyWeighed) await weigh(tx, today, trace.kg); // C10 : le poids saisi devient la pesée du jour
    return id;
  });
}
