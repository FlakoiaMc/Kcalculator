import { alternativesOf } from '../../db/analysis.ts';
import { ActionRow, List, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';

/** Ce que l'IA proposait d'autre, en tête de « Changer l'aliment » (I10). En toucher un le cherche. */
export function Alternatives({ lineId, onPick }: { lineId: number; onPick: (name: string) => void }) {
  const names = useLive((db) => alternativesOf(db, lineId), [lineId]);
  if (!names?.length) return null;
  return (
    <Section title="Peut-être plutôt">
      <List>
        {names.map((name) => (
          <ActionRow key={name} label={name} icon="search" onPress={() => onPick(name)} />
        ))}
      </List>
    </Section>
  );
}
