import type { Budget } from '../../core/budget.ts';
import { scoreBlocks } from '../../core/gauge.ts';
import { dayScore, lowestPart, scoreGaps } from '../../core/score.ts';
import type { DayTotal } from '../../core/types.ts';
import home from '../home/Home.module.css';
import { Button, Hero } from '../kit/index.ts';
import { openSheet, useNav } from '../nav.ts';
import { gapTexts, partText, withoutText } from './words.ts';

/** Le score du jour, dans la même jauge que les calories, en gris : la deuxième page de l'accueil (J25). Mène à son détail (S10). */
export function ScoreCard({ day, total, budget, pending }: { day: string; total: DayTotal | null; budget: Budget | null; pending: number }) {
  const today = useNav((state) => state.today);
  const result = dayScore(total, budget, pending);
  const lowest = result && lowestPart(result.parts);
  const text = result
    ? withoutText(result.parts) || (lowest ? `${lowest.label} : ${partText(lowest)}` : 'Chaque part a tous ses points.')
    : gapTexts(scoreGaps(total, budget, pending), pending).join(' ');
  const number = String(result?.score ?? '?');
  const suffix = result && day === today ? 'sur 100, à cet instant' : 'sur 100';
  const open = () => openSheet({ name: 'score', day });
  return (
    <Hero
      blocks={scoreBlocks(result?.score ?? null)}
      number={number}
      suffix={suffix}
      label={`Score du jour : ${number} ${suffix}`}
      onPress={open}
      chip={
        <Button small onPress={open}>
          Score du jour
        </Button>
      }
    >
      <p className={home.caption}>{text}</p>
    </Hero>
  );
}
