import { version } from '../../../package.json';
import { referenceVersion } from '../../db/reference.ts';
import { useFoodsNote } from '../foods.ts';
import { Row } from '../kit/index.ts';
import { useLive } from '../live.ts';
import styles from './settings.module.css';

export const VersionRow = () => <Row title="KCalculator" icon="flame" value={version} />;

/** La table Ciqual telle qu'elle est dans la base (A7), pour Sources : elle arrive après le premier affichage. */
export function CiqualVersion() {
  const note = useFoodsNote();
  const ciqual = useLive(async (db) => (await referenceVersion(db)) ?? null, [note]);
  return <p className={styles.version}>{ciqual ? `Empreinte de la table : ${ciqual}` : note}</p>;
}
