import { latest, nextOf } from '../../core/badges.ts';
import { readBadges } from '../../db/badges.ts';
import { Panel } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { push, useNav } from '../nav.ts';
import styles from './Badges.module.css';
import { Medal } from './Medal.tsx';
import { badgeName, missingText } from './words.ts';

/** La carte « Jalons » de Progrès : combien, les trois derniers, le prochain ; mène à l'écran 'badges'. */
export function BadgesCard() {
  const today = useNav((state) => state.today);
  const badges = useLive((db) => readBadges(db, today), [today]);
  if (!badges) return null;
  const reached = latest(badges);
  const next = nextOf(badges);
  return (
    <Panel className={styles.card}>
      <button type="button" className={styles.press} onClick={() => push({ name: 'badges' })}>
        <span className={styles.top}>
          <span>
            <span className={styles.name}>Jalons</span>
            <span className={styles.number}>
              {' '}
              {reached.length}
              <span className={styles.of}> / {badges.length}</span>
            </span>
          </span>
          <span className={styles.medals}>
            {(reached.length ? reached.slice(0, 3) : next ? [next] : []).map((badge) => (
              <Medal key={badge.family + badge.step} badge={badge} />
            ))}
          </span>
        </span>
        {next && (
          <span className={styles.quiet}>
            {' '}
            Prochain : {badgeName(next)}, {missingText(next)}
          </span>
        )}
      </button>
    </Panel>
  );
}
