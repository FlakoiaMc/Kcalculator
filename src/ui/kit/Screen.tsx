import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useLayer } from '../layer.ts';
import { back } from '../nav.ts';
import { cx } from './cx.ts';
import { useLayerFocus } from './focus.ts';
import { hide } from './hide.ts';
import { Icon } from './Icon.tsx';
import { move } from './motion.ts';
import styles from './Screen.module.css';

interface ScreenProps {
  /** Nom de l'écran, lu par VoiceOver ; en grand en haut du contenu, puis en petit dans la barre une fois défilé. */
  title: string;
  /** À la place du grand titre : un nom qui se modifie (TitleField). */
  heading?: ReactNode;
  /** À droite de « Retour ». */
  action?: ReactNode;
  /** En bas, ne défile pas : suit le clavier. */
  footer?: ReactNode;
  children: ReactNode;
}

/** Un écran poussé par-dessus : « Retour », titre, action. */
export function Screen({ title, heading, action, footer, children }: ScreenProps) {
  const { top, leaving, quiet, gone } = useLayer();
  const screen = useRef<HTMLElement>(null);
  const [mark, scrolled] = useScrolled();

  useLayerFocus(screen);
  useLayoutEffect(() => {
    const element = screen.current!;
    const beneath = element.previousElementSibling!;
    if (leaving) {
      void move(beneath, { transform: 'translateX(-25%)' }, { transform: 'none' });
      void move(element, { transform: 'none' }, { transform: 'translateX(100%)' }, true).then(gone);
    } else if (!quiet) {
      void move(beneath, { transform: 'none' }, { transform: 'translateX(-25%)' });
      void move(element, { transform: 'translateX(100%)' }, { transform: 'none' });
    }
  }, [leaving]);

  return (
    <section ref={screen} className={styles.screen} {...hide(!top)} aria-label={title} tabIndex={-1}>
      <header className={cx(styles.bar, scrolled && styles.scrolled)}>
        <button type="button" className={styles.back} onClick={back}>
          <Icon name="back" size="1.3em" />
          Retour
        </button>
        <span className={styles.small} aria-hidden="true">
          {title}
        </span>
        <div className={styles.action}>{action}</div>
      </header>
      <div className={styles.content} data-scroll>
        <div ref={mark}>{heading ?? <h1 className={styles.title}>{title}</h1>}</div>
        {children}
      </div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </section>
  );
}

interface PageProps {
  title: string;
  /** Le titre devient un bouton : le jour affiché ouvre le calendrier. */
  onTitle?: () => void;
  action?: ReactNode;
  /** Ce qui flotte au-dessus du contenu : FloatingButton. */
  floating?: ReactNode;
  children: ReactNode;
}

/** Un onglet : grand titre fixe, contenu qui défile, place pour la barre d'onglets en bas. */
export function Page({ title, onTitle, action, floating, children }: PageProps) {
  const [mark, scrolled] = useScrolled();
  return (
    <main className={styles.page}>
      <header className={cx(styles.pageBar, scrolled && styles.scrolled)}>
        <h1 className={styles.pageTitle}>
          {onTitle ? (
            <button type="button" onClick={onTitle}>
              {title}
              <Icon name="down" size="0.7em" />
            </button>
          ) : (
            title
          )}
        </h1>
        {action}
      </header>
      <div className={cx(styles.content, styles.docked)} data-scroll>
        <div ref={mark} className={styles.mark} />
        {children}
      </div>
      <div className={styles.fade} />
      {floating}
    </main>
  );
}

/** Vrai quand le repère est passé sous la barre. */
function useScrolled() {
  const mark = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const element = mark.current!;
    const watcher = new IntersectionObserver(([entry]) => setScrolled(!entry!.isIntersecting), {
      root: element.parentElement,
    });
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);
  return [mark, scrolled] as const;
}
