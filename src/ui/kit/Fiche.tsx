import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { back } from '../nav.ts';
import { pastelStyle, type Pastel } from './Badge.tsx';
import { IconButton } from './Button.tsx';
import { cx } from './cx.ts';
import { hide } from './hide.ts';
import { usePushed } from './Screen.tsx';
import styles from './Fiche.module.css';

interface FicheProps {
  /** Le nom de l'écran, pour VoiceOver ; le visible est dans `children`. */
  title: string;
  /** Posée sur le pastel : une assiette (Plate), un emballage (Package) ou les aliments. */
  picture: ReactNode;
  pastel: Pastel;
  /** Où commence le panneau, en px sous l'heure : 252 sur les maquettes ; moins si la fiche a beaucoup à montrer. */
  stage?: number;
  /** En haut à droite : ⋯, ou l'étoile. */
  action?: ReactNode;
  /** L'image défilée, ceci la remplace à côté de « Retour » : sa vignette, le nom, les calories. */
  compact?: ReactNode;
  /** En bas, ne défile pas : l'action principale. */
  footer?: ReactNode;
  children: ReactNode;
}

/** La fiche d'un plat (partie 6) : son image sur un pastel, puis un panneau crème. Un repas ouvert et une recette ont la même. */
export function Fiche({ title, picture, pastel, stage = 252, action, compact, footer, children }: FicheProps) {
  const screen = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [past, setPast] = useState(false);
  const { top } = usePushed(screen);
  useEffect(() => {
    const scroller = panel.current!.parentElement!;
    const bar = screen.current!.querySelector('header')!;
    const look = () => setPast(panel.current!.getBoundingClientRect().top <= bar.getBoundingClientRect().bottom - 20);
    look();
    scroller.addEventListener('scroll', look, { passive: true });
    return () => scroller.removeEventListener('scroll', look);
  }, []);
  return (
    <section
      ref={screen}
      className={styles.fiche}
      style={{ ...pastelStyle(pastel), '--stage': `${stage}px` } as CSSProperties}
      {...hide(!top)}
      aria-label={title}
      tabIndex={-1}
    >
      <header className={cx(styles.bar, past && styles.past)}>
        <IconButton label="Retour" icon="back" tone="top" onPress={back} />
        <div className={styles.compact} {...hide(!past)}>
          {compact}
        </div>
        {action}
      </header>
      <div className={styles.content} data-scroll>
        <div className={styles.stage}>{picture}</div>
        <div ref={panel} className={styles.panel}>
          {children}
        </div>
      </div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </section>
  );
}
