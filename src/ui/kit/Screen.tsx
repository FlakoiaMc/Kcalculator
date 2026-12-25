import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefCallback, type RefObject } from 'react';
import { useLayer } from '../layer.ts';
import { back } from '../nav.ts';
import { IconButton } from './Button.tsx';
import { cx } from './cx.ts';
import { useLayerFocus } from './focus.ts';
import { hide } from './hide.ts';
import { Icon } from './Icon.tsx';
import { move } from './motion.ts';
import styles from './Screen.module.css';

/** Un écran poussé arrive de la droite et repart par là, avec celui du dessous. */
export function usePushed(screen: RefObject<HTMLElement | null>): { top: boolean } {
  const { top, leaving, quiet, gone } = useLayer();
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
  return { top };
}

interface ScreenProps {
  /** Nom de l'écran, à côté de « Retour ». */
  title: string;
  /** En haut du contenu, un titre à lui : un nom qui se modifie (TitleField). Celui de la barre ne se montre qu'une fois défilé. */
  heading?: ReactNode;
  /** À la place du titre, à côté de « Retour » : un champ de recherche. Le titre reste, pour VoiceOver. */
  bar?: ReactNode;
  /** En face du titre. */
  action?: ReactNode;
  /** En bas, ne défile pas : suit le clavier. */
  footer?: ReactNode;
  /** Ce qui flotte au-dessus du contenu : les onglets et le + (TabDock), pour un écran qui reste dans son onglet. */
  floating?: ReactNode;
  children: ReactNode;
}

/** Un écran poussé par-dessus : « Retour », titre, action. */
export function Screen({ title, heading, bar, action, footer, floating, children }: ScreenProps) {
  const screen = useRef<HTMLElement>(null);
  const [mark, scrolled] = useScrolled();
  const { top } = usePushed(screen);

  return (
    <section ref={screen} className={styles.screen} {...hide(!top)} aria-label={title} tabIndex={-1}>
      <header className={cx(styles.bar, scrolled && styles.scrolled)}>
        <IconButton label="Retour" icon="back" tone="top" onPress={back} />
        {heading ? (
          <span className={cx(styles.name, styles.echo)} aria-hidden="true">
            {title}
          </span>
        ) : (
          <h1 className={cx(bar ? styles.spoken : styles.name)}>{title}</h1>
        )}
        {bar && <div className={styles.fill}>{bar}</div>}
        <div className={styles.action}>{action}</div>
      </header>
      <div className={cx(styles.content, !!floating && styles.docked)} data-scroll>
        <div ref={mark} className={cx(!heading && styles.mark)}>
          {heading}
        </div>
        {children}
      </div>
      {floating && <div className={styles.fade} />}
      {floating}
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
  /** Le bandeau réduit (J33). Le titre défile alors avec le contenu, et lui descend quand `shown` : useGone dit quand. */
  band?: { content: ReactNode; shown: boolean };
  children: ReactNode;
}

/** Un onglet : grand titre, contenu qui défile, place pour la barre d'onglets en bas. */
export function Page({ title, onTitle, action, floating, band, children }: PageProps) {
  const [mark, scrolled] = useScrolled();
  const bar = (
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
  );
  return (
    <main className={styles.page}>
      {!band && bar}
      <div className={cx(styles.content, styles.docked)} data-scroll>
        <div ref={mark} className={styles.mark} />
        {band && bar}
        {children}
      </div>
      {band && (
        <div className={styles.band} {...hide(!band.shown)}>
          {band.content}
        </div>
      )}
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

/**
 * Vrai quand la jauge de cet élément a quitté l'écran par le haut : le bandeau réduit la remplace (J33). Au défilement plutôt que par un
 * IntersectionObserver : sur la seconde page du carrousel, la première jauge est hors de l'écran de côté, et ne préviendrait plus de rien.
 */
export function useGone(): [ref: RefCallback<HTMLElement>, gone: boolean] {
  const [gone, setGone] = useState(false);
  const ref = useCallback((element: HTMLElement | null) => {
    const scroller = element?.closest('[data-scroll]');
    if (!element || !scroller) return;
    const look = () => {
      const gauge = element.querySelector('[data-gauge]');
      if (gauge) setGone(gauge.getBoundingClientRect().bottom <= scroller.getBoundingClientRect().top);
    };
    look();
    scroller.addEventListener('scroll', look, { passive: true });
    return () => scroller.removeEventListener('scroll', look);
  }, []);
  return [ref, gone];
}
