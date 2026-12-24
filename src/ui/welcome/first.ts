import type { Db } from '../../db/db.ts';

const PLACE = 'kcal.welcome';

/** Vrai au tout premier lancement, sans repas ni cible, et si le parcours n'a été ni passé, ni fini. */
export async function isFirstLaunch(db: Db): Promise<boolean> {
  if (localStorage.getItem(PLACE)) return false;
  const row = await db.get<{ used: number }>(
    'SELECT EXISTS (SELECT 1 FROM entry) OR EXISTS (SELECT 1 FROM target_period) AS used',
  );
  return !row!.used;
}

/** Passé ou fini : il ne revient plus. */
export const markWelcomed = (): void => localStorage.setItem(PLACE, 'vu');
