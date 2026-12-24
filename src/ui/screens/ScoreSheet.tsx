import { dayTitle } from '../../core/day.ts';
import { dayScore, scoreGaps } from '../../core/score.ts';
import { dayView } from '../../db/journal.ts';
import { budgetOn } from '../../db/targets.ts';
import { Button, List, Row, Sheet } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { push, useNav } from '../nav.ts';
import { Bar } from '../score/Bar.tsx';
import styles from '../score/Score.module.css';
import { gapTexts, partText, RULES } from '../score/words.ts';

/** D'où vient le score d'un jour : chaque part, ses points, sa règle. Aucun conseil. */
export function ScoreSheet({ day }: { day: string }) {
  const today = useNav((state) => state.today);
  const read = useLive(async (db) => ({ total: (await dayView(db, day)).total, budget: await budgetOn(db, day) }), [day]);
  if (!read) return <Sheet title="Score du jour">{null}</Sheet>;
  const { total, budget } = read;
  const pending = total?.pending ?? 0;
  const result = dayScore(total, budget, pending);
  const gaps = scoreGaps(total, budget, pending);
  return (
    <Sheet title="Score du jour">
      <div className={styles.total}>
        <div className={styles.quiet}>
          {dayTitle(day, today)}
          {result && day === today && ', à cet instant'}
        </div>
        <div className={styles.number}>
          {result?.score ?? '?'}
          <span className={styles.of}> / 100</span>
        </div>
        {result && <Bar ratio={result.score / 100} />}
        {gapTexts(gaps, pending).map((text) => (
          <p key={text}>{text}</p>
        ))}
        {gaps.includes('target') && <Button onPress={() => push({ name: 'targets' })}>Choisir mes cibles</Button>}
      </div>
      {result && (
        <List label="Les cinq parts">
          {result.parts.map((part) => (
            <Row key={part.key} title={part.label} value={part.unknown ? '?' : `${part.points} / ${part.of}`} detail={part.unknown ? 'Des valeurs manquent : cette part ne compte pas.' : partText(part)}>
              <div className={styles.part}>
                <Bar ratio={part.points / part.of} />
                <p className={styles.quiet}>{RULES[part.key]}</p>
              </div>
            </Row>
          ))}
        </List>
      )}
      <p className={styles.quiet}>
        Calculé sur cet iPhone, d'après tes cibles et des repères d'adulte : fibres et sucres de l'Anses, sel de l'OMS.
      </p>
    </Sheet>
  );
}
