import type { BadgeView } from '../../core/badges.ts';
import { Icon, Panel } from '../kit/index.ts';
import { push } from '../nav.ts';
import styles from './Badges.module.css';
import { Medal } from './Medal.tsx';
import { badgeName } from './words.ts';

/** Sur l'accueil, le jour où un jalon est atteint : rien à fermer, elle s'en va avec le jour. */
export function Reached({ badge, today }: { badge: BadgeView; today: string }) {
  return (
    <Panel className={styles.card}>
      <button type="button" className={styles.reached} onClick={() => push({ name: 'badges' })}>
        <Medal badge={badge} />
        <span className={styles.words}>
          <span className={styles.name}>{badgeName(badge)}</span>
          <span className={styles.quiet}> Jalon atteint {badge.day === today ? "aujourd'hui" : 'ce jour-là'}</span>
        </span>
        <Icon name="next" size="1.1rem" />
      </button>
    </Panel>
  );
}
