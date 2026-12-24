import { useState } from 'react';
import { GOALS } from '../../core/activities.ts';
import { readWeek } from '../../db/body.ts';
import { activeSetup, listSetups } from '../../db/setups.ts';
import { useDraft } from '../drafts.ts';
import { EmptyState, List, Screen, SearchField, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { push } from '../nav.ts';
import { matching } from '../setups/match.ts';
import { GoalFace } from '../setups/GoalTile.tsx';
import tiles from '../setups/GoalTile.module.css';
import { Rename } from '../setups/Rename.tsx';
import { SetupRow } from '../setups/SetupRow.tsx';
import styles from '../setups/Setups.module.css';

/** Les setups, l'actif en tête, puis les six objectifs (C7 à C9). */
export function SetupsScreen() {
  const found = useLive(async (db) => ({ all: await listSetups(db), active: (await activeSetup(db))?.id, week: await readWeek(db) }), []);
  const [query, setQuery] = useState('');
  const [renaming, setRenaming] = useDraft<{ id: number; name: string } | null>('draft.setup', null);
  if (!found) return <Screen title="Setups">{null}</Screen>;

  const shown = matching(found.all, query);
  return (
    <Screen title="Setups">
      {found.all.length > 0 && <SearchField label="Chercher un setup" value={query} onChange={setQuery} />}
      {shown.length > 0 && (
        <ul className={styles.cards} aria-label="Setups">
          {shown.map((setup) =>
            renaming?.id === setup.id ? (
              <li key={setup.id}>
                <List>
                  <Rename
                    {...renaming}
                    onChange={(name) => setRenaming({ id: setup.id, name })}
                    onDone={() => setRenaming(null)}
                  />
                </List>
              </li>
            ) : (
              <SetupRow
                key={setup.id}
                setup={setup}
                active={setup.id === found.active}
                week={found.week}
                onRename={() => setRenaming({ id: setup.id, name: setup.name })}
              />
            ),
          )}
        </ul>
      )}
      {found.all.length === 0 && <EmptyState text="Aucun setup. Choisis un objectif pour créer le premier." />}
      {found.all.length > 0 && shown.length === 0 && <EmptyState text={`Rien pour “${query.trim()}”.`} />}
      <Section title="Créer depuis un objectif">
        <ul className={tiles.grid} aria-label="Objectifs">
          {GOALS.map(({ id, label, delta }) => (
            <li key={id}>
              <button type="button" className={tiles.tile} onClick={() => push({ name: 'estimate', goal: id, forNew: true })}>
                <GoalFace label={label} delta={delta} />
              </button>
            </li>
          ))}
        </ul>
      </Section>
    </Screen>
  );
}
