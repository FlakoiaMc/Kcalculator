import { useRef, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { pageAfter } from './gesture.ts';
import { hide } from './hide.ts';
import { move } from './motion.ts';
import { useDrag } from './useDrag.ts';
import styles from './Pager.module.css';

interface PagerProps {
  /** −1 : la page d'avant ; 1 : celle d'après. */
  onTurn: (direction: 1 | -1) => void;
  /** La page à −1, 0 ou 1 de celle affichée. */
  children: (offset: -1 | 0 | 1) => ReactNode;
}

/** Des pages qu'on balaie de côté, sans fin : bandeau de semaine, mois du calendrier. */
export function Pager({ onTurn, children }: PagerProps) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useDrag({
    axis: 'x',
    onMove: (dx) => (track.current!.style.transform = `translateX(${dx}px)`),
    onEnd: (dx, velocity) => {
      const element = track.current!;
      const width = element.offsetWidth;
      const direction = pageAfter(dx, velocity, width);
      element.style.transform = '';
      // La nouvelle page prend la place du milieu, puis glisse depuis l'endroit où le doigt l'a laissée.
      if (direction) flushSync(() => onTurn(direction));
      void move(element, { transform: `translateX(${dx + direction * width}px)` }, { transform: 'none' });
    },
  });
  return (
    <div className={styles.window} {...drag}>
      <div ref={track} className={styles.track}>
        {([-1, 0, 1] as const).map((offset) => (
          <div key={offset} className={styles.page} style={{ left: `${offset * 100}%` }} {...hide(offset !== 0)}>
            {children(offset)}
          </div>
        ))}
      </div>
    </div>
  );
}
