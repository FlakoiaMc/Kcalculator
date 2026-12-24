/** Hors du cadre depuis ce temps, un code peut compter à nouveau. */
const AWAY = 1000;

/** La caméra voit encore le code qu'elle vient de lire : il ne compte qu'une fois. Les heures sont en millisecondes. */
export function createGate() {
  let last: string | undefined;
  let seenAt = 0;
  return {
    accepts(code: string, now: number): boolean {
      const same = code === last && now - seenAt < AWAY;
      last = code;
      seenAt = now;
      return !same;
    },
    /** La caméra rouvre : le temps passé fermée ne compte pas comme une sortie du cadre. */
    resume(now: number): void {
      seenAt = now;
    },
  };
}
