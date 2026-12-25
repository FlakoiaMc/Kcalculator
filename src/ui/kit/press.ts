/**
 * Un doigt resté appuyé finit parfois par un clic, sur la feuille qui vient de s'ouvrir sous lui. Ce clic-là est avalé.
 * Au clavier (detail 0), un clic passe toujours.
 */
export function swallowClick(): void {
  const stop = new AbortController();
  const options = { capture: true, signal: stop.signal };
  window.addEventListener(
    'click',
    (event) => {
      if (!event.detail) return;
      event.preventDefault();
      event.stopPropagation();
      stop.abort();
    },
    options,
  );
  window.addEventListener('pointerdown', () => stop.abort(), options);
}

/** Le second toucher d'un double toucher, en ms puis en points d'écran autour du premier. */
export const DOUBLE_TAP = 400;
const NEAR = 40;

let last = { x: 0, y: 0 };
let deafUntil = 0;

/**
 * Ce que le doigt vient de toucher s'en va : le second toucher d'un double toucher tomberait sur ce qui était dessous, une
 * autre ligne, « Supprimer » compris. Il est avalé, au même endroit seulement : viser vite autre chose reste possible.
 */
export function ignoreDoubleTap(): void {
  deafUntil = performance.now() + DOUBLE_TAP;
}

/** Appelée une fois, par startNav : le toucher doit être connu avant l'action qu'il déclenche. */
export function watchTaps(target: Pick<Window, 'addEventListener'>, signal: AbortSignal): void {
  deafUntil = 0;
  const isSecond = ({ clientX: x, clientY: y }: MouseEvent) => performance.now() < deafUntil && Math.hypot(x - last.x, y - last.y) < NEAR;
  const onClick = (event: MouseEvent) => {
    // Le doigt seul : ni le clavier, ni la souris. Un vieux Safari ne dit pas quel pointeur a cliqué.
    if (!event.detail || (event as PointerEvent).pointerType === 'mouse') return;
    const { clientX: x, clientY: y } = event;
    if (isSecond(event)) {
      event.preventDefault();
      event.stopPropagation();
    } else last = { x, y };
  };
  target.addEventListener('click', onClick, { capture: true, signal });
  // Avalé aussi avant le clic : sinon le champ qui vient de s'ouvrir perd le clavier.
  target.addEventListener('mousedown', (event) => isSecond(event) && event.preventDefault(), { capture: true, signal });
}
