import type { Budget } from '../../core/budget.ts';
import { dayScore, lowestPart, scoreGaps } from '../../core/score.ts';
import type { DayTotal } from '../../core/types.ts';
import { Panel } from '../kit/index.ts';
import { openSheet, useNav } from '../nav.ts';
import { Bar } from './Bar.tsx';
import styles from './Score.module.css';
import { gapTexts, partText, withoutText } from './words.ts';

/** La carte « Score du jour », sur la deuxième page de l'accueil ; mène à sa feuille. */
export function ScoreCard({ day, total, budget, pending }: { day: string; total: DayTotal | null; budget: Budget | null; pending: number }) {
  const today = useNav((state) => state.today);
  const result = dayScore(total, budget, pending);
  const lowest = result && lowestPart(result.parts);
  const text = result
    ? withoutText(result.parts) || (lowest ? `${lowest.label} : ${partText(lowest)}` : 'Chaque part a tous ses points.')
    : gapTexts(scoreGaps(total, budget, pending), pending).join(' ');
  return (
    <Panel className={styles.card}>
      <button type="button" className={styles.press} onClick={() => openSheet({ name: 'score', day })}>
        <span className={styles.head}>
          <span className={styles.name}>Score du jour</span>
          {result && day === today && <span className={styles.quiet}> à cet instant</span>}
        </span>
        <span className={styles.number}>
          {' '}
          {result?.score ?? '?'}
          <span className={styles.of}> / 100</span>
        </span>
        <Bar ratio={(result?.score ?? 0) / 100} />
        <span className={styles.quiet}> {text}</span>
      </button>
    </Panel>
  );
}
