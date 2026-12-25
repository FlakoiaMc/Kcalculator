import type { Weighing } from '../../core/trends.ts';
import { lastWeighing } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { recalculated } from '../../db/progress.ts';
import { activeSetup } from '../../db/setups.ts';
import { readState } from '../../db/state.ts';

/** app_state : la pesée, et ce que demandait le lait (C25), pour lesquels « Plus tard » a été touché. */
export const LATER = 'recalc.later';

/** Ce qui déplace la cible : la dernière pesée, ou l'allaitement. */
export interface Shift extends Weighing {
  milk?: number;
  why: 'weight' | 'nursing';
}

type Later = Weighing & { milk?: number };
export const isPutOff = (now: Later, later: Later | undefined): boolean =>
  later?.day === now.day && later.kg === now.kg && (later.milk ?? 0) === (now.milk ?? 0);

/** Ce qui appelle un nouveau calcul de la cible (C22), ou null s'il n'y a rien à proposer. */
export async function readProposal(db: Db, today: string): Promise<Shift | null> {
  const weighed = await lastWeighing(db, today);
  const next = weighed && (await recalculated(db, today));
  if (!next) return null;
  const { milk } = next.trace;
  const now = { ...weighed, ...(milk && { milk }) };
  if (isPutOff(now, await readState<Later>(db, LATER))) return null;
  const before = (await activeSetup(db))!.estimate!.milk ?? 0;
  return { ...now, why: before === (milk ?? 0) ? 'weight' : 'nursing' };
}
