import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useLayerFocus } from '../kit/focus.ts';
import { hide } from '../kit/hide.ts';
import { Icon } from '../kit/index.ts';
import { move } from '../kit/motion.ts';
import { useLayer } from '../layer.ts';
import styles from './Welcome.module.css';

interface FrameProps {
  title: string;
  /** Sous la question, une phrase. */
  help?: ReactNode;
  step: number;
  count: number;
  /** Absent sur le premier écran : il n'y a rien derrière. */
  onBack: (() => void) | undefined;
  onSkip: () => void;
  footer: ReactNode;
  children: ReactNode;
}

/** Un écran du parcours. Pas le Screen du kit : « Retour » y revient à la question d'avant, sans fermer. */
export function Frame({ title, help, step, count, onBack, onSkip, footer, children }: FrameProps) {
  const { top, leaving, gone } = useLayer();
  const screen = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);

  useLayerFocus(screen);
  useLayoutEffect(() => {
    if (leaving) void move(screen.current!, { opacity: 1 }, { opacity: 0 }, true).then(gone);
  }, [leaving]);
  // Une nouvelle question se lit depuis son début, à l'œil comme avec VoiceOver.
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    content.current!.scrollTop = 0;
    heading.current!.focus({ preventScroll: true });
  }, [step]);

  return (
    <section ref={screen} className={styles.screen} {...hide(!top)} aria-label="Bienvenue" tabIndex={-1}>
      <header className={styles.bar}>
        <div className={styles.side}>
          {onBack && (
            <button type="button" className={styles.barButton} onClick={onBack}>
              <Icon name="back" size="1.3em" />
              Retour
            </button>
          )}
        </div>
        <button type="button" className={styles.barButton} onClick={onSkip}>
          Passer
        </button>
        <div
          className={styles.track}
          role="progressbar"
          aria-label="Avancement"
          aria-valuemin={1}
          aria-valuemax={count}
          aria-valuenow={step + 1}
          style={{ '--done': (step + 1) / count } as CSSProperties}
        />
      </header>
      <div ref={content} className={styles.content} data-scroll>
        <div className={styles.question}>
          <h1 ref={heading} className={styles.title} tabIndex={-1}>
            {title}
          </h1>
          {help && <p className={styles.help}>{help}</p>}
        </div>
        {children}
      </div>
      <div className={styles.footer}>{footer}</div>
    </section>
  );
}
