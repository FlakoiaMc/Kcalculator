/** Seuils des gestes, en px, ms et px/ms. Fonctions pures : useDrag.ts et useLongPress.ts suivent le doigt. */
export const LONG_PRESS = 450;
/** Largeur du bouton que découvre une rangée balayée. */
export const ROW_ACTION = 96;
const SLOP = 8;
const FLICK = 0.4;

export interface Point {
  at: number;
  x: number;
}

/** Le sens d'un mouvement, ou null tant que le doigt a trop peu bougé pour trancher. */
export function axisOf(dx: number, dy: number): 'x' | 'y' | null {
  if (Math.hypot(dx, dy) < SLOP) return null;
  return Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
}

/** Un doigt qui s'arrête avant de lâcher ne lance rien. */
export function velocityOf(points: readonly Point[], now: number): number {
  const recent = points.filter(({ at }) => now - at <= 80);
  const [first, last] = [recent[0], recent.at(-1)];
  return first && last && last.at > first.at ? (last.x - first.x) / (last.at - first.at) : 0;
}

/** Une rangée lâchée à `x` px de sa place : refermée, ouverte sur son bouton, ou action faite. */
export function settleRow(x: number, velocity: number, width: number): 'closed' | 'open' | 'run' {
  if (x >= 0 || velocity > FLICK) return 'closed';
  if (x < -width * 0.4) return 'run';
  return x < -ROW_ACTION / 2 || velocity < -FLICK ? 'open' : 'closed';
}

/** Une page de semaine ou de mois : 1 pour la suivante, −1 pour la précédente, 0 si elle revient. */
export function pageAfter(dx: number, velocity: number, width: number): -1 | 0 | 1 {
  const turnedBack = velocity * dx < 0 && Math.abs(velocity) > FLICK;
  if (turnedBack || (Math.abs(dx) < width / 3 && Math.abs(velocity) < FLICK)) return 0;
  return dx < 0 ? 1 : -1;
}

export function closesSheet(dy: number, velocity: number, height: number): boolean {
  return dy > 0 && velocity > -FLICK && (dy > height / 3 || velocity > FLICK);
}
