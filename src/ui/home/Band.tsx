import { headline } from '../../core/format.ts';
import { dayBlocks } from '../../core/gauge.ts';
import { round } from '../../core/numbers.ts';
import { BlockBand, Line, MACROS } from '../kit/index.ts';
import { bandMacro } from './amounts.ts';
import styles from './Home.module.css';
import { eatenBySection, type SummaryProps } from './Summary.tsx';

/** Remonter en haut, d'où qu'on touche le bandeau. */
const scrollUp = (from: HTMLElement) => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  from.closest('main')!.querySelector('[data-scroll]')!.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
};

/** Le jour en réduit, fixé en haut dès que la jauge a quitté l'écran (J33) : les calories, les vingt blocs, ce qui reste de chaque macro. */
export function Band({ title, today, total, entries, budget, mode }: SummaryProps & { title: string; today: boolean }) {
  const eaten = round(total?.kcal ?? 0);
  const pending = entries.filter((entry) => !entry.lines.length).length;
  const { prefix, number, suffix } = headline({ budget: budget && budget.kcal, eaten, unknown: (total?.kcal_unknown ?? 0) + pending, mode });
  // « Aujourd'hui, il te reste 920 kcal » : la phrase a déjà dit le reste.
  const says = today && budget !== null && mode === 'remaining' && eaten <= budget.kcal;
  return (
    <button type="button" className={styles.band} onClick={(event) => scrollUp(event.currentTarget)}>
      <span className={styles.pair}>
        <span className={styles.when}>{says ? `${title}, il te reste` : title}</span>
        <span className={styles.left}>
          {prefix} <b>{number}</b> {says ? 'kcal' : suffix}
        </span>
      </span>
      <BlockBand blocks={dayBlocks(eatenBySection(entries), budget && budget.kcal)} />
      <span className={styles.three}>
        {MACROS.map(({ key, label }) => {
          const amount = total?.[key] ?? 0;
          const target = budget && budget[key];
          return (
            <span key={key} className={styles.macro}>
              <span className={styles.pair}>
                <span className={styles.name}>{label}</span> <b>{bandMacro({ eaten: amount, target, unknown: (total?.[`${key}_unknown`] ?? 0) + pending, mode })}</b>
              </span>
              <Line ratio={target === null ? null : amount / (target || 1)} tone={key} />
            </span>
          );
        })}
      </span>
    </button>
  );
}
