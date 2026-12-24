import { useState } from 'react';
import { fmtGrams, fmtKcal, plural } from '../../core/format.ts';
import { useDraft } from '../drafts.ts';
import {
  ActionRow, Button, EmptyState, IconButton, List, Row, SearchField, Section, Sheet, StateTag,
} from '../kit/index.ts';
import { closeSheet, push } from '../nav.ts';
import { toast } from '../toast.ts';
import { LINES, type DemoLine } from './demo.ts';

const MORE: DemoLine[] = Array.from({ length: 12 }, (_, i) => {
  const line = LINES[i % 3]!;
  return { ...line, id: 100 + i, name: `${line.name} n° ${i + 1}` };
});

/** Le modèle de la feuille d'ajout : champ en haut, « Terminé » en bas, liste qui défile entre les deux. */
export function DemoAdd() {
  const [query, setQuery] = useDraft('draft.search', '');
  const [added, setAdded] = useState(0);
  const found = [...LINES, ...MORE].filter(({ name }) => name.toLowerCase().includes(query.toLowerCase()));
  const rows = (lines: readonly DemoLine[]) =>
    lines.map((line) => (
      <Row
        key={line.id}
        title={line.name}
        tags={<StateTag state={line.state} />}
        detail={`${fmtKcal(line.kcal)} pour ${fmtGrams(100)}`}
        note={line.quantity}
        onPress={() => push({ name: 'entry', entryId: 1 })}
        trailing={<IconButton label={`Ajouter ${line.name}`} icon="plus" tone="fill" onPress={() => setAdded(added + 1)} />}
      />
    ));
  return (
    <Sheet
      title="Ajouter"
      full
      header={<SearchField value={query} onChange={setQuery} autoFocus />}
      footer={
        <>
          <span>{added > 0 && `${added} ${plural(added, 'aliment')} · ${fmtKcal(132 * added)}`}</span>
          <Button tone="primary" onPress={closeSheet}>
            Terminé
          </Button>
        </>
      }
    >
      {!query && (
        <List>
          <ActionRow
            label="Copier d'hier"
            icon="copy"
            detail="3 entrées"
            onPress={() => toast('3 entrées copiées', async () => {})}
          />
        </List>
      )}
      {found.length > 0 ? (
        <Section title={query ? 'Résultats' : 'Déjà utilisés'}>
          <List>{rows(found)}</List>
        </Section>
      ) : (
        <EmptyState text={`Rien pour “${query}”.`}>
          <Button icon="plus" onPress={() => push({ name: 'food', seedName: query })}>
            Créer “{query}”
          </Button>
        </EmptyState>
      )}
    </Sheet>
  );
}
