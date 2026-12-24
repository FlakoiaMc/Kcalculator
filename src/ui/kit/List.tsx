import { useEffect, useRef, useState, type ReactNode } from 'react';
import { openSheet, type MenuAction } from '../nav.ts';
import { IconButton } from './Button.tsx';
import { cx } from './cx.ts';
import { ROW_ACTION, settleRow } from './gesture.ts';
import { hide } from './hide.ts';
import { Icon, type IconName } from './Icon.tsx';
import { move } from './motion.ts';
import { useDrag } from './useDrag.ts';
import { useLongPress } from './useLongPress.ts';
import styles from './List.module.css';

/** Une surface blanche à coins de 24. */
export function Card({ children }: { children: ReactNode }) {
  return <div className={cx(styles.card, styles.padded)}>{children}</div>;
}

interface SectionProps {
  title?: string;
  /** En face du titre : le total d'un repas. */
  aside?: ReactNode;
  children: ReactNode;
}

/** Un groupe et son intertitre. */
export function Section({ title, aside, children }: SectionProps) {
  return (
    <section>
      {title && (
        <div className={styles.heading}>
          <h2>{title}</h2>
          {aside && <span className={styles.aside}>{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Des rangées dans une carte, séparées par un filet. */
export function List({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul className={styles.card} aria-label={label}>
      {children}
    </ul>
  );
}

interface RowProps {
  /** Toujours en tête : le nom que lit VoiceOver commence par lui. */
  title: string;
  /** Contre le titre : StateTag, Badge. */
  tags?: ReactNode;
  /** En face du titre, en gras : « 396 kcal ». */
  value?: ReactNode;
  /** Deuxième ligne, plus discrète : « 12:30 », MacroDots, l'un après l'autre. */
  detail?: ReactNode;
  /** En face du détail : la quantité qu'ajoute le +. */
  note?: ReactNode;
  /** À gauche : une image, un StatusDot. */
  leading?: ReactNode;
  /** À gauche, dans un rond gris : ce que fait la rangée se voit avant de se lire. */
  icon?: IconName;
  /** Un bouton à droite, à part : le + d'un résultat. */
  trailing?: ReactNode;
  /** Ce que lit VoiceOver, si le texte affiché ne suffit pas (spokenLine). */
  spoken?: string;
  onPress?: () => void;
  /** Bouton ⋯, et appui long sur la rangée : les mêmes actions. */
  menu?: readonly MenuAction[];
  /** Balayer vers la gauche : « Supprimer », ajouté aussi à la fin du menu. Agit sans confirmer, avec annulation (J15). */
  onDelete?: () => void;
  /** Sous la rangée : l'éditeur d'une ligne ouverte. */
  children?: ReactNode;
}

export function Row(props: RowProps) {
  const { title, tags, value, detail, note, icon, trailing, spoken, onPress, menu = [], onDelete, children } = props;
  const leading = icon ? <Medallion icon={icon} /> : props.leading;
  const actions = onDelete ? [...menu, { label: 'Supprimer', icon: 'trash' as const, run: onDelete }] : menu;
  const openMenu = () => openSheet({ name: 'menu', title, actions });
  const longPress = useLongPress(actions.length ? openMenu : undefined);
  const { row, front, open, drag } = useSwipe(onDelete);

  const main = (
    <>
      {leading && <span className={styles.leading}>{leading}</span>}
      <span className={styles.body}>
        <span className={styles.pair}>
          <span className={styles.title}>
            {title}
            {tags && <span className={styles.tags}> {tags}</span>}
          </span>
          {value && <span className={styles.value}> {value}</span>}
        </span>
        {(detail || note) && (
          <span className={cx(styles.pair, styles.detail)}>
            <span className={styles.facts}> {detail}</span>
            {note && <span> {note}</span>}
          </span>
        )}
      </span>
    </>
  );
  return (
    <li ref={row} className={styles.row}>
      {onDelete && (
        <button type="button" className={styles.delete} style={{ width: ROW_ACTION }} {...hide(!open)} onClick={onDelete}>
          Supprimer
        </button>
      )}
      <div ref={front} className={styles.front} {...(onDelete && drag)}>
        <div className={styles.line}>
          {onPress ? (
            <button
              type="button"
              className={cx(styles.main, styles.press)}
              aria-label={spoken}
              onClick={onPress}
              {...longPress}
            >
              {main}
            </button>
          ) : (
            <div className={styles.main} {...longPress}>
              {main}
            </div>
          )}
          {(trailing || actions.length > 0) && (
            <span className={styles.trailing}>
              {trailing}
              {actions.length > 0 && <IconButton label={`Plus : ${title}`} icon="more" onPress={openMenu} />}
            </span>
          )}
        </div>
        {children && <div className={styles.below}>{children}</div>}
      </div>
    </li>
  );
}

/** Une icône dans un rond gris de 40. */
export function Medallion({ icon }: { icon: IconName }) {
  return (
    <span className={styles.medallion}>
      <Icon name={icon} size={20} />
    </span>
  );
}

interface ActionRowProps {
  label: string;
  icon: IconName;
  detail?: ReactNode;
  onPress: () => void;
}

/** Une rangée qui mène ailleurs ou agit : « Ajouter un aliment », « Voir le calcul ». */
export function ActionRow({ label, icon, detail, onPress }: ActionRowProps) {
  return (
    <li className={styles.row}>
      <button type="button" className={cx(styles.main, styles.press, styles.action)} onClick={onPress}>
        <Icon name={icon} />
        <span className={styles.pair}>
          <span className={styles.title}>{label}</span>
          {detail && <span className={styles.value}> {detail}</span>}
        </span>
      </button>
    </li>
  );
}

/** Balayage vers la gauche : découvre « Supprimer », ou supprime d'un seul geste s'il va loin. */
function useSwipe(onDelete: (() => void) | undefined) {
  const row = useRef<HTMLLIElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const rest = open ? -ROW_ACTION : 0;

  // Une seule rangée ouverte : le toucher suivant, ailleurs, la referme.
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!row.current!.contains(event.target as Node)) slide(0);
    };
    window.addEventListener('pointerdown', close, true);
    return () => window.removeEventListener('pointerdown', close, true);
  }, [open]);

  /** Du doigt, ou de sa place, jusqu'à `to`. */
  function slide(to: number) {
    const element = front.current!;
    const { transform } = getComputedStyle(element);
    element.style.transform = to ? `translateX(${to}px)` : '';
    setOpen(to === -ROW_ACTION);
    return move(element, { transform }, { transform: `translateX(${to}px)` }).then(() => {
      if (!element.style.transform) row.current?.removeAttribute('data-swiped');
    });
  }

  const drag = useDrag({
    axis: 'x',
    accepts: (dx) => open || dx < 0,
    onMove: (dx) => {
      row.current!.setAttribute('data-swiped', '');
      front.current!.style.transform = `translateX(${Math.min(0, rest + dx)}px)`;
    },
    onEnd: (dx, velocity) => {
      const width = front.current!.offsetWidth;
      const state = settleRow(rest + dx, velocity, width);
      if (state === 'run') {
        // Elle finit de sortir pendant que la base répond, puis revient si rien n'a été supprimé.
        void slide(-width).then(() => front.current && slide(0));
        onDelete!();
      } else void slide(state === 'open' ? -ROW_ACTION : 0);
    },
  });
  return { row, front, open, drag };
}
