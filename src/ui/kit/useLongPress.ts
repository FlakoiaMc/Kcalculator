import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';
import { axisOf, LONG_PRESS } from './gesture.ts';
import { swallowClick } from './press.ts';

/**
 * Appui long de 450 ms ; bouger ou défiler l'annule. L'action doit aussi exister dans un bouton visible :
 * passe par `menu` de Row, qui fait les deux. Sans action : aucun geste.
 */
export function useLongPress(run: (() => void) | undefined) {
  const press = useRef({ timer: 0, x: 0, y: 0 });
  const cancel = () => clearTimeout(press.current.timer);
  useEffect(() => cancel, []);
  if (!run) return {};

  return {
    onPointerDown(event: PointerEvent) {
      cancel();
      if (!event.isPrimary || event.button) return;
      const timer = window.setTimeout(() => {
        swallowClick();
        run();
      }, LONG_PRESS);
      press.current = { timer, x: event.clientX, y: event.clientY };
    },
    onPointerMove(event: PointerEvent) {
      if (axisOf(event.clientX - press.current.x, event.clientY - press.current.y)) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (event: MouseEvent) => event.preventDefault(),
  };
}
