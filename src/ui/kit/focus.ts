import { useLayoutEffect, type RefObject } from 'react';
import { useLayer } from '../layer.ts';

/** Safari ne donne pas le focus au bouton touché : on retient le dernier, pour le lui rendre à la fermeture. */
let pressed: HTMLElement | null = null;

/** Pour chaque écran ouvert : son bouton, puis celui de l'écran où il était, et ainsi de suite. */
const openers = new WeakMap<Node, HTMLElement[]>();

function openersOf(button: HTMLElement | null): HTMLElement[] {
  let node: Node | null = button;
  while (node && !openers.has(node)) node = node.parentNode;
  return button ? [button, ...((node && openers.get(node)) ?? [])] : [];
}

/** Le premier qui l'accepte : un menu ou une feuille remplacée est parti avec son bouton. */
function giveBack(buttons: readonly HTMLElement[]): void {
  for (const button of buttons) {
    button.focus({ preventScroll: true });
    if (document.activeElement === button) return;
  }
}

/** Au lancement (App.tsx). Rend de quoi tout débrancher. */
export function startFocus(): () => void {
  const stop = new AbortController();
  const on = (type: string, run: (event: Event) => void) =>
    document.addEventListener(type, run, { capture: true, passive: true, signal: stop.signal });
  const remember = ({ target }: Event) => {
    pressed = (target as Element).closest('button') ?? pressed;
  };
  const root = document.documentElement;
  on('click', remember);
  on('pointerdown', (event) => {
    remember(event);
    root.removeAttribute('data-keys');
  });
  // Le contour du focus ne sert qu'au clavier : un focus rendu après un toucher n'a rien à dessiner (theme.css).
  on('keydown', (event) => {
    if ((event as KeyboardEvent).key === 'Tab') root.setAttribute('data-keys', '');
  });
  on('touchstart', () => {}); // sans écouteur de toucher, Safari n'applique pas :active
  return () => stop.abort();
}

/**
 * L'écran qui s'ouvre prend le focus : son champ marqué `data-autofocus`, sinon lui-même. Fermé, il le rend au bouton
 * qui l'a ouvert. À appeler avant d'animer l'arrivée : iOS décale la page pour montrer un champ pas encore à sa place.
 */
export function useLayerFocus(root: RefObject<HTMLElement | null>): void {
  const { leaving } = useLayer();
  useLayoutEffect(() => {
    if (leaving) return;
    const back = openersOf(pressed);
    if (root.current) openers.set(root.current, back);
    const field = root.current?.querySelector<HTMLElement>('[data-autofocus]');
    (field ?? root.current)?.focus({ preventScroll: true });
    // Un instant plus tard : ce qui est dessous vient de redevenir actif. Encore couvert, il refuse le focus.
    return () => queueMicrotask(() => giveBack(back));
  }, [leaving, root]);
}
