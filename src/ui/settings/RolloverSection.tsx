import { ROLLOVER_LIMITS, setRollover, targetOn } from '../../db/targets.ts';
import { stepBy } from '../estimate/choice.ts';
import { List, Section, StepperField } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import { useNav } from '../nav.ts';
import { Switch } from '../sport/Switch.tsx';
import styles from './settings.module.css';

const { usual, ...CAP } = ROLLOVER_LIMITS;

/** Le report du reste d'hier (C21) : éteint par défaut. */
export function RolloverSection() {
  const today = useNav((state) => state.today);
  const target = useLive((db) => targetOn(db, today), [today]);
  const cap = target?.rollover_cap ?? 0;
  const save = (next: number) => write((tx) => setRollover(tx, next, today));
  return (
    <Section title="Report">
      <div className={styles.text}>
        <List>
          <li>
            <Switch label="Report du reste d'hier" checked={cap > 0} disabled={!target} onChange={(on) => save(on ? usual : 0)} />
          </li>
          {cap > 0 && <StepperField label="Plafond" {...CAP} integer value={cap} step={stepBy(50, CAP)} onChange={save} />}
        </List>
        <p className={styles.quiet}>
          {target === null
            ? "Choisis d'abord tes cibles."
            : "Ce qu'il te restait hier s'ajoute au budget du jour, jusqu'au plafond, en kcal. Un jour vide ou incomplet ne reporte rien."}
        </p>
      </div>
    </Section>
  );
}
