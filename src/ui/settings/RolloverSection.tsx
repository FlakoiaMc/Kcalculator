import { dayOf } from '../../core/day.ts';
import { ROLLOVER_LIMITS, setRollover, targetOn } from '../../db/targets.ts';
import { stepBy } from '../estimate/choice.ts';
import { List, Medallion, StepperField } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import { useNav } from '../nav.ts';
import { Switch } from '../sport/Switch.tsx';
import styles from './settings.module.css';

const { usual, ...CAP } = ROLLOVER_LIMITS;

/** Le report du reste d'hier (C21) : éteint par défaut. */
export function RolloverSection() {
  const today = useNav((state) => state.today);
  // Lu et écrit au jour de l'horloge : minuit a pu passer écran ouvert, et hier ne change pas.
  const target = useLive((db) => targetOn(db, dayOf(new Date())), [today]);
  const cap = target?.rollover_cap ?? 0;
  const save = (next: number) => write((tx) => setRollover(tx, next, dayOf(new Date())));
  return (
    <List>
      <li>
        <div className={styles.toggle}>
          <Medallion icon="again" />
          <Switch label="Report du reste d'hier" checked={cap > 0} disabled={!target} onChange={(on) => save(on ? usual : 0)} />
        </div>
        {target === null && <p className={styles.why}>Choisis d'abord tes cibles.</p>}
        {cap > 0 && (
          <p className={styles.why}>
            Ce qu'il te restait hier s'ajoute au budget du jour, jusqu'au plafond, en kcal. Un jour vide ou incomplet ne reporte rien.
          </p>
        )}
      </li>
      {cap > 0 && <StepperField label="Plafond" {...CAP} integer value={cap} step={stepBy(50, CAP)} onChange={save} />}
    </List>
  );
}
