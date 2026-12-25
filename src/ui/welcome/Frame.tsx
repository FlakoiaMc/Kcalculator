import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useLayerFocus } from '../kit/focus.ts';
import { hide } from '../kit/hide.ts';
import { Icon } from '../kit/index.ts';
import { move } from '../kit/motion.ts';
import { useLayer } from '../layer.ts';
import { back } from '../nav.ts';
import { isOpen } from './answers.ts';
import styles from './Welcome.module.css';

interface FrameProps {
  title: string;
  /** Sous la question, une phrase. */
  help?: ReactNode;
  step: number;
  count: number;
  onSkip: () => void;
  footer: ReactNode;
  children: ReactNode;
}

/** Une question du parcours. Pas le Screen du kit : pas de petit titre, mais « Passer » et l'avancement. */
export function Frame({ title, help, step, count, onSkip, footer, children }: FrameProps) {
  const { top, leaving, quiet, gone } = useLayer();
  const screen = useRef<HTMLElement>(null);
  const wasTop = useRef(top);

  useLayerFocus(screen);
  useLayoutEffect(() => {
    const element = screen.current!;
    const beneath = step ? element.previousElementSibling : null;
    if (!leaving) {
      if (quiet || !beneath) return;
      void move(beneath, { transform: 'none' }, { transform: 'translateX(-25%)' });
      void move(element, { transform: 'translateX(100%)' }, { transform: 'none' });
    } else if (isOpen() && beneath) {
      void move(beneath, { transform: 'translateX(-25%)' }, { transform: 'none' });
      void move(element, { transform: 'none' }, { transform: 'translateX(100%)' }, true).then(gone);
    } else if (wasTop.current) void move(element, { opacity: 1 }, { opacity: 0 }, true).then(gone);
    else gone(); // fini ou passé : les questions d'avant ne se revoient pas à travers la dernière
  }, [leaving]);
  useLayoutEffect(() => {
    if (!leaving) wasTop.current = top;
  }, [top, leaving]);

  return (
    <section ref={screen} className={styles.screen} {...hide(!top)} aria-label="Bienvenue" tabIndex={-1}>
      <header className={styles.bar}>
        <div className={styles.side}>
          {step > 0 && (
            <button type="button" className={styles.barButton} onClick={back}>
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
          style={{ '--from': step / count, '--done': (step + 1) / count } as CSSProperties}
        />
      </header>
      <div className={styles.content} data-scroll>
        <div className={styles.question}>
          <h1 className={styles.title} tabIndex={-1} data-autofocus>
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
