import type { Activity } from '../../core/activities.ts';
import { EmptyState, List, Row, Section } from '../kit/index.ts';
import { Family } from './Family.tsx';
import { sportsShown } from './session.ts';

interface PickProps {
  query: string;
  /** Identifiants des activités déjà notées, la dernière d'abord. */
  recentIds: readonly string[];
  onPick: (activity: Activity) => void;
}

/** Les 61 activités : les dernières notées d'abord (S6), puis famille par famille. */
export function Pick({ query, recentIds, onPick }: PickProps) {
  const { recent, others } = sportsShown(query, recentIds);
  const families = [...new Set(others.map(({ category }) => category))];
  const group = (title: string, activities: readonly Activity[]) => (
    <Section key={title} title={title}>
      <List>
        {activities.map((activity) => (
          <Row key={activity.id} title={activity.label} leading={<Family name={activity.label} />} onPress={() => onPick(activity)} />
        ))}
      </List>
    </Section>
  );
  if (!recent.length && !others.length) return <EmptyState text={`Rien pour “${query.trim()}”.`} />;
  return (
    <>
      {recent.length > 0 && group('Dernières activités', recent)}
      {families.map((family) => group(family, others.filter(({ category }) => category === family)))}
    </>
  );
}
