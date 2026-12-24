import { version } from '../../../package.json';
import { referenceVersion } from '../../db/reference.ts';
import { useFoodsNote } from '../foods.ts';
import { Row } from '../kit/index.ts';
import { useLive } from '../live.ts';

/** L'appli, et la table Ciqual telle qu'elle est dans la base (A7) : elle arrive après le premier affichage. Des rangées, dans une List. */
export function VersionRows() {
  const note = useFoodsNote();
  const ciqual = useLive(async (db) => (await referenceVersion(db)) ?? null, [note]);
  return (
    <>
      <Row title="Ciqual 2025" icon="recipe" value={ciqual} detail={ciqual === null && note} />
      <Row title="KCalculator" icon="flame" value={version} />
    </>
  );
}
