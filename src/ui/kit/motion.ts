/** Feuille qui monte, écran qui glisse : 280 ms, courbe d'iOS (plan, partie 4). */
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * Anime un élément de `from` à `to`. Rend une promesse toujours tenue : tout de suite si le mouvement est réduit.
 * `stay` : garde la pose finale, pour un élément qu'on retire ensuite.
 */
export async function move(element: Element, from: Keyframe, to: Keyframe, stay = false): Promise<void> {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const animation = element.animate([from, to], { duration: 280, easing: EASE, fill: stay ? 'forwards' : 'none' });
  await animation.finished.catch(() => undefined);
}
