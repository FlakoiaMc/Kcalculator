import { version } from '../../../package.json';
import { referenceVersion } from '../../db/reference.ts';
import { useFoodsNote } from '../foods.ts';
import { List, Row, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';

/** L'appli, et la table Ciqual telle qu'elle est dans la base (A7) : elle arrive après le premier affichage. */
export function VersionSection() {
  const note = useFoodsNote();
  const ciqual = useLive(async (db) => (await referenceVersion(db)) ?? null, [note]);
  return (
    <Section title="Version">
      <List>
        <Row title="KCalculator" value={version} />
        <Row title="Ciqual 2025" value={ciqual} detail={ciqual === null && note} />
      </List>
    </Section>
  );
}
