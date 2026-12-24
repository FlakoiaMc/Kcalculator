import { plural } from '../../core/format.ts';
import { Icon } from '../kit/index.ts';
import { goTab } from '../nav.ts';
import styles from './Home.module.css';

/** Les jours d'affilée (S5), à droite du titre ; mène à Progrès. */
export function StreakPill({ days }: { days: number }) {
  if (!days) return null;
  return (
    <button type="button" className={styles.streak} aria-label={`${days} ${plural(days, 'jour')} d'affilée`} onClick={() => goTab('progress')}>
      <span data-decor>
        <Icon name="flame" size={20} />
        {days}
      </span>
    </button>
  );
}
