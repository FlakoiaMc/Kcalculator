import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { move } from '../kit/motion.ts';
import styles from '../kit/Sheet.module.css';

/**
 * Ce qui monte par-dessus la caméra : la fiche lue, ou le code à taper. Le dessin d'une feuille, posé sur l'écran du scanner et non dans
 * la pile : le fermer rend la caméra.
 */
export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = panel.current!;
    // Dans le geste : sans cela, iOS n'ouvre pas le clavier.
    (element.querySelector<HTMLElement>('[data-autofocus]') ?? element).focus({ preventScroll: true });
    void move(element, { transform: 'translateY(100%)' }, { transform: 'none' });
  }, []);
  return (
    <>
      <div className={styles.backdrop} onClick={onClose} />
      <div ref={panel} className={styles.sheet} role="dialog" aria-label={title} tabIndex={-1}>
        <button type="button" className={styles.handle} aria-label="Fermer" onClick={onClose} />
        <div className={styles.content}>{children}</div>
      </div>
    </>
  );
}
