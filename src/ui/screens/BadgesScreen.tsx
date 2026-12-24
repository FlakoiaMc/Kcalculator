import { latest, type BadgeView } from '../../core/badges.ts';
import { readBadges } from '../../db/badges.ts';
import styles from '../badges/Badges.module.css';
import { Medal } from '../badges/Medal.tsx';
import { badgeName, badgeState } from '../badges/words.ts';
import { Panel, Screen, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';

/** Les jalons atteints, le dernier d'abord, puis ceux à venir. */
export function BadgesScreen() {
  const today = useNav((state) => state.today);
  const badges = useLive((db) => readBadges(db, today), [today]);
  if (!badges) return <Screen title="Jalons">{null}</Screen>;
  const reached = latest(badges);
  return (
    <Screen title="Jalons">
      {reached.length > 0 && <Medals title="Atteints" badges={reached} today={today} />}
      {reached.length < badges.length && <Medals title="À venir" badges={badges.filter(({ day }) => !day)} today={today} />}
    </Screen>
  );
}

function Medals({ title, badges, today }: { title: string; badges: readonly BadgeView[]; today: string }) {
  return (
    <Section title={title} aside={badges.length}>
      <Panel>
        <ul className={styles.grid} aria-label={title}>
          {badges.map((badge) => (
            <li key={badge.family + badge.step}>
              <Medal badge={badge} />
              <span className={styles.label}> {badgeName(badge)}</span>
              <span className={styles.state}> {badgeState(badge, today)}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </Section>
  );
}
