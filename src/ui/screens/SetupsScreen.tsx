import { useState } from 'react';
import { GOALS } from '../../core/activities.ts';
import { readWeek } from '../../db/body.ts';
import { activeSetup, listSetups } from '../../db/setups.ts';
import { useDraft } from '../drafts.ts';
import { EmptyState, List, Row, Screen, SearchField, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { push } from '../nav.ts';
import { deltaText, matching } from '../setups/match.ts';
import { Rename } from '../setups/Rename.tsx';
import { SetupRow } from '../setups/SetupRow.tsx';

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
        <List label="Setups">
          {shown.map((setup) =>
            renaming?.id === setup.id ? (
              <Rename
                key={setup.id}
                {...renaming}
                onChange={(name) => setRenaming({ id: setup.id, name })}
                onDone={() => setRenaming(null)}
              />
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
        </List>
      )}
      {found.all.length === 0 && <EmptyState text="Aucun setup. Choisis un objectif pour créer le premier." />}
      {found.all.length > 0 && shown.length === 0 && <EmptyState text={`Rien pour “${query.trim()}”.`} />}
      <Section title="Créer depuis un objectif">
        <List label="Objectifs">
          {GOALS.map(({ id, label, delta }) => (
            <Row
              key={id}
              title={label}
              detail={deltaText(delta)}
              onPress={() => push({ name: 'estimate', goal: id, forNew: true })}
            />
          ))}
        </List>
      </Section>
    </Screen>
  );
}
