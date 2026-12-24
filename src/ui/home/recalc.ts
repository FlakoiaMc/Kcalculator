import { lastWeighing } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { recalculated } from '../../db/progress.ts';
import { readState } from '../../db/state.ts';

export interface Weighing {
  day: string;
  kg: number;
}

/** app_state : la pesée pour laquelle « Plus tard » a été touché. */
export const LATER = 'recalc.later';

export const isPutOff = (weighed: Weighing, later: Weighing | undefined): boolean =>
  later?.day === weighed.day && later.kg === weighed.kg;

/** La pesée qui appelle un nouveau calcul de la cible (C22), ou null s'il n'y a rien à proposer. */
export async function readProposal(db: Db, today: string): Promise<Weighing | null> {
  const weighed = await lastWeighing(db, today);
  if (!weighed || isPutOff(weighed, await readState<Weighing>(db, LATER))) return null;
  return (await recalculated(db, today)) ? weighed : null;
}
