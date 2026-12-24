import type { Activity } from '../../core/activities.ts';
import { EmptyState, List, Row, Section } from '../kit/index.ts';
import { sportsShown } from './session.ts';

interface PickProps {
  query: string;
  /** Identifiants des activités déjà notées, la dernière d'abord. */
  recentIds: readonly string[];
  onPick: (activity: Activity) => void;
}

/** Les 61 activités, les dernières notées d'abord (S6). */
export function Pick({ query, recentIds, onPick }: PickProps) {
  const { recent, others } = sportsShown(query, recentIds);
  const row = (activity: Activity) => (
    <Row key={activity.id} title={activity.label} detail={activity.category} onPress={() => onPick(activity)} />
  );
  if (!recent.length && !others.length) return <EmptyState text={`Rien pour “${query.trim()}”.`} />;
  return (
    <>
      {recent.length > 0 && (
        <Section title="Dernières activités">
          <List>{recent.map(row)}</List>
        </Section>
      )}
      {others.length > 0 && (
        <Section title={recent.length ? 'Autres activités' : 'Activités'}>
          <List>{others.map(row)}</List>
        </Section>
      )}
    </>
  );
}
