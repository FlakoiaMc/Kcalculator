import { useState } from 'react';
import type { Change } from '../../core/diff.ts';
import type { FoodUnit } from '../../core/types.ts';
import { Badge, Button, List, Section, Sheet } from '../kit/index.ts';
import styles from './Correction.module.css';
import { describe } from './describe.ts';

interface ChangesProps {
  changes: readonly Change[];
  /** Les mesures de chaque fiche citée. */
  units: ReadonlyMap<number, FoodUnit[]>;
  phrase: string;
  message: string;
  portions: number;
  busy: boolean;
  onApply: (changes: readonly Change[]) => void;
  onGiveUp: () => void;
}

/** Les différences, à cocher : rien ne change avant « Appliquer » (I14). */
export function Changes({ changes: proposed, units, phrase, message, portions, busy, onApply, onGiveUp }: ChangesProps) {
  // Figées à l'ouverture : une relecture de la base ne décoche rien.
  const [changes, setChanges] = useState(proposed);
  const toggle = (index: number) =>
    setChanges(changes.map((change, i) => (i === index ? { ...change, checked: !change.checked } : change)));
  const different = changes.some(({ kind }) => kind !== 'kept');
  const chosen = changes.some(({ kind, checked }) => kind !== 'kept' && checked);

  return (
    <Sheet
      title="Corriger"
      footer={
        <>
          <Button tone={different ? 'quiet' : 'primary'} disabled={busy} onPress={onGiveUp}>
            Ne rien changer
          </Button>
          {different && (
            <Button tone="primary" disabled={busy || !chosen} onPress={() => onApply(changes)}>
              Appliquer
            </Button>
          )}
        </>
      }
    >
      <div className={styles.stack}>
        <p className={styles.phrase}>« {phrase} »</p>
        {message && <p>{message}</p>}
        {!different && <p>Aucune différence proposée.</p>}
        <Section {...(portions !== 1 && { title: 'Pour 1 portion' })}>
          <List label="Différences">
            {changes.map((change, i) => (
              <ChangeRow key={i} change={change} units={units.get(change.line?.food_id ?? 0)} onToggle={() => toggle(i)} />
            ))}
          </List>
        </Section>
      </div>
    </Sheet>
  );
}

function ChangeRow({ change, units, onToggle }: { change: Change; units: FoodUnit[] | undefined; onToggle: () => void }) {
  const { label, before, after } = describe(change, units);
  const kept = change.kind === 'kept';
  const facts = (
    <span className={styles.facts}>
      <span className={styles.kind}>
        {label}
        {!kept && change.line?.origin === 'user' && (
          <>
            {' '}
            <Badge>saisie à la main</Badge>
          </>
        )}
      </span>
      {before && (
        <span className={after ? styles.before : undefined}>
          {after && 'Avant : '}
          {before}
        </span>
      )}
      {after && (
        <span>
          {before && 'Après : '}
          {after}
        </span>
      )}
    </span>
  );
  // Une ligne gardée n'a rien à décider : pas de case.
  return (
    <li className={styles.row}>
      {kept ? (
        <div className={styles.kept}>{facts}</div>
      ) : (
        <label className={styles.choice}>
          <input type="checkbox" className={styles.box} checked={change.checked} onChange={onToggle} />
          {facts}
        </label>
      )}
    </li>
  );
}
