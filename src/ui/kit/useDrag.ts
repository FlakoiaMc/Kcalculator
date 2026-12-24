import { useRef, type PointerEvent } from 'react';
import { axisOf, velocityOf, type Point } from './gesture.ts';

interface Drag {
  axis: 'x' | 'y';
  /** Décide, une fois le sens connu, si le geste est pour nous. `target` : là où le doigt s'est posé. */
  accepts?: (delta: number, target: Element) => boolean;
  onMove: (delta: number) => void;
  /** Le doigt se lève. Geste repris par le navigateur : 0, 0. */
  onEnd: (delta: number, velocity: number) => void;
}

interface Gesture {
  x: number;
  y: number;
  target: Element;
  points: Point[];
  state: 'waiting' | 'dragging' | 'refused';
}

/**
 * Suit un doigt dans un seul sens. L'autre reste au navigateur : pose `touch-action: pan-y` sur ce qui se balaie de côté.
 * S'il prend le geste pour défiler, il l'annonce par `pointercancel` et tout revient en place.
 */
export function useDrag({ axis, accepts, onMove, onEnd }: Drag) {
  const gesture = useRef<Gesture | null>(null);
  const along = (event: PointerEvent, from: Gesture) =>
    axis === 'x' ? event.clientX - from.x : event.clientY - from.y;

  const finish = (event: PointerEvent, cancelled: boolean) => {
    const g = gesture.current;
    gesture.current = null;
    if (g?.state !== 'dragging') return;
    if (cancelled) onEnd(0, 0);
    else onEnd(along(event, g), velocityOf(g.points, event.timeStamp));
  };

  return {
    onPointerDown(event: PointerEvent) {
      if (!event.isPrimary || event.button) return;
      const { clientX: x, clientY: y, target } = event;
      gesture.current = { x, y, target: target as Element, points: [], state: 'waiting' };
    },
    onPointerMove(event: PointerEvent) {
      const g = gesture.current;
      if (!g || !event.isPrimary || g.state === 'refused') return;
      const delta = along(event, g);
      if (g.state === 'waiting') {
        const sense = axisOf(event.clientX - g.x, event.clientY - g.y);
        if (!sense) return;
        g.state = sense === axis && (accepts?.(delta, g.target) ?? true) ? 'dragging' : 'refused';
        if (g.state === 'refused') return;
        event.currentTarget.setPointerCapture(event.pointerId); // et plus aucun clic pour ce qui est sous le doigt
      }
      g.points.push({ at: event.timeStamp, x: delta });
      onMove(delta);
    },
    onPointerUp: (event: PointerEvent) => finish(event, false),
    onPointerCancel: (event: PointerEvent) => finish(event, true),
  };
}
