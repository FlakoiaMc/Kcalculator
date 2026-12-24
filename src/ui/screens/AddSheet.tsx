import { memo, useDeferredValue } from 'react';
import { fmtKcal } from '../../core/format.ts';
import { search, stateOf } from '../../core/search.ts';
import { useDraft } from '../drafts.ts';
import { useFoods, useFoodsNote } from '../foods.ts';
import { Button, EmptyState, List, Row, SearchField, Sheet, StateTag } from '../kit/index.ts';
import { closeSheet } from '../nav.ts';

/**
 * Ébauche : la feuille d'ajout (partie 6) cherche, mais n'ajoute pas encore. Au premier aliment, l'entrée naît : appelle
 * alors openSheet({ name: 'add', entryId }), la feuille la retient et les suivants la rejoignent (J5).
 */
export function AddSheet(_: { entryId?: number; replaceLineId?: number }) {
  const [query, setQuery] = useDraft('draft.search', '');
  return (
    <Sheet
      title="Ajouter"
      full
      header={<SearchField value={query} onChange={setQuery} autoFocus />}
      footer={
        <>
          <span />
          <Button tone="primary" onPress={closeSheet}>
            Terminé
          </Button>
        </>
      }
    >
      {/* La lettre tapée s'affiche d'abord, les résultats la rattrapent (partie 16 : moins de 100 ms par frappe). */}
      <Results query={useDeferredValue(query)} />
    </Sheet>
  );
}

const Results = memo(function Results({ query }: { query: string }) {
  const foods = useFoods();
  const note = useFoodsNote();
  const found = foods && query.trim().length > 1 ? search(query, foods) : [];
  if (!found.length) return <EmptyState text={foods ? "Rien pour l'instant." : note} />;
  return (
    <List label="Résultats">
      {found.map(({ item }) => (
        <Row
          key={item.id}
          title={item.name}
          tags={<StateTag state={stateOf(item.label)} />}
          detail={`${fmtKcal(item.kcal)} pour 100 g`}
        />
      ))}
    </List>
  );
});
