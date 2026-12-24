import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLayer } from '../layer.ts';
import { closeSheet } from '../nav.ts';
import { cx } from './cx.ts';
import { useLayerFocus } from './focus.ts';
import { closesSheet } from './gesture.ts';
import { hide } from './hide.ts';
import { move } from './motion.ts';
import { useDrag } from './useDrag.ts';
import styles from './Sheet.module.css';

interface SheetProps {
  /** Nom de la feuille pour VoiceOver ; affiché en titre, sauf si `header` le remplace. */
  title: string;
  /** En haut, ne défile pas : un champ de recherche. */
  header?: ReactNode;
  /** En bas, ne défile pas : suit le clavier. */
  footer?: ReactNode;
  /** Toute la hauteur, quel que soit le contenu : la feuille ne saute pas pendant la frappe. */
  full?: boolean;
  children: ReactNode;
}

/** Une feuille qui monte. Se ferme par sa poignée, en la glissant, par le fond, le geste retour ou Échap. */
export function Sheet({ title, header, footer, full, children }: SheetProps) {
  const { top, leaving, quiet, gone } = useLayer();
  const backdrop = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useLayerFocus(panel);
  useLayoutEffect(() => {
    const sheet = panel.current!;
    const shade = backdrop.current!;
    if (leaving) {
      // Elle part de là où le doigt l'a laissée.
      void move(shade, { opacity: getComputedStyle(shade).opacity }, { opacity: 0 }, true);
      void move(sheet, { transform: getComputedStyle(sheet).transform }, { transform: 'translateY(100%)' }, true).then(gone);
    } else if (!quiet) {
      void move(shade, { opacity: 0 }, { opacity: 1 });
      void move(sheet, { transform: 'translateY(100%)' }, { transform: 'none' });
    }
  }, [leaving]);

  const drag = useDrag({
    axis: 'y',
    // Dans la liste, tirer vers le bas ne descend la feuille que si la liste est déjà tout en haut.
    accepts: (dy, target) => !content.current!.contains(target) || (dy > 0 && content.current!.scrollTop <= 0),
    onMove: (dy) => {
      const y = Math.max(0, dy);
      panel.current!.style.transform = `translateY(${y}px)`;
      backdrop.current!.style.opacity = String(1 - y / panel.current!.offsetHeight);
    },
    onEnd: (dy, velocity) => {
      if (closesSheet(dy, velocity, panel.current!.offsetHeight)) return closeSheet();
      for (const element of [panel.current!, backdrop.current!]) {
        const { transform, opacity } = getComputedStyle(element);
        element.removeAttribute('style');
        void move(element, { transform, opacity }, { transform: 'none', opacity: 1 });
      }
    },
  });
  usePullDown(content);

  return (
    <div className={styles.layer} {...hide(!top)}>
      <div ref={backdrop} className={styles.backdrop} onClick={closeSheet} />
      <div
        ref={panel}
        className={cx(styles.sheet, full && styles.full)}
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        {...drag}
      >
        <div className={styles.head}>
          <button type="button" className={styles.handle} aria-label="Fermer" onClick={closeSheet} />
          {header ?? <h2 className={styles.title}>{title}</h2>}
        </div>
        <div ref={content} className={styles.content} data-scroll>
          {children}
        </div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>
  );
}

/** En haut d'une liste, tirer vers le bas n'a rien à faire défiler : on le dit au navigateur, qui nous laisse le geste. */
function usePullDown(content: { current: HTMLElement | null }) {
  useEffect(() => {
    const list = content.current!;
    let start = 0;
    const onStart = (event: TouchEvent) => (start = event.touches[0]!.clientY);
    const onMove = (event: TouchEvent) => {
      if (list.scrollTop <= 0 && event.touches[0]!.clientY > start && event.cancelable) event.preventDefault();
    };
    list.addEventListener('touchstart', onStart, { passive: true });
    list.addEventListener('touchmove', onMove, { passive: false });
    return () => {
      list.removeEventListener('touchstart', onStart);
      list.removeEventListener('touchmove', onMove);
    };
  }, [content]);
}
