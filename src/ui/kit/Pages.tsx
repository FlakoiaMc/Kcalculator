import { Children, useRef, useState, type ReactNode } from 'react';
import { cx } from './cx.ts';
import styles from './Pages.module.css';

interface PagesProps {
  /** Le nom de chaque page, dans l'ordre : « Fibres, sucres et sel ». */
  labels: readonly string[];
  children: ReactNode;
}

/** Des pages côte à côte, qu'on balaie. Les points disent où l'on est ; les toucher mène à la suivante. */
export function Pages({ labels, children }: PagesProps) {
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const next = (current + 1) % labels.length;
  const go = (index: number) => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.current!.scrollTo({ left: index * track.current!.clientWidth, behavior: calm ? 'auto' : 'smooth' });
  };
  return (
    <div>
      <div
        ref={track}
        className={styles.track}
        onScroll={({ currentTarget: { scrollLeft, clientWidth } }) => setCurrent(Math.round(scrollLeft / clientWidth))}
      >
        {Children.toArray(children).map((page, i) => (
          <div key={labels[i]} className={styles.page} role="group" aria-label={labels[i]}>
            {page}
          </div>
        ))}
      </div>
      <button type="button" className={styles.dots} aria-label={`Page suivante : ${labels[next]}`} onClick={() => go(next)}>
        {labels.map((label, i) => (
          <span key={label} className={cx(styles.dot, i === current && styles.on)} />
        ))}
      </button>
    </div>
  );
}
