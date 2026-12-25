import { useEffect, useState } from 'react';
import { activeFilters } from '../../core/recipeSearch.ts';
import { Button, EmptyState, Screen } from '../kit/index.ts';
import { push } from '../nav.ts';
import { clearFilters, useChoice } from '../recipes/choice.ts';
import { Chips } from '../recipes/results/Chips.tsx';
import { ResultList } from '../recipes/results/ResultList.tsx';
import styles from '../recipes/results/Results.module.css';
import { SearchBar } from '../recipes/results/SearchBar.tsx';
import { useFound } from '../recipes/results/useFound.ts';
import { Arrival } from '../recipes/tab/Arrival.tsx';
import { TabDock } from '../TabBar.tsx';

/** Les recettes trouvées, leurs filtres et leur tri (R19 à R21). */
export function ResultsScreen() {
  const { asked, filters, context, cards } = useFound('results');
  // Lu une fois : le clavier s'ouvre dans le geste qui amène l'écran, ou pas du tout.
  const [typing] = useState(() => useChoice.getState().typing);
  useEffect(() => useChoice.setState({ typing: true }), []);
  return (
    <Screen title="Recettes" bar={<SearchBar typing={typing} />} floating={<TabDock />}>
      <div className={styles.page}>
        {context && <Chips filters={filters} remaining={context.remaining} />}
        <Arrival />
        {cards && cards.length > 0 && <ResultList cards={cards} filters={filters} asked={asked} />}
        {cards?.length === 0 && (
          <EmptyState text={asked.trim() ? `Rien pour “${asked.trim()}”.` : 'Rien avec ces filtres.'}>
            <Button icon="link" tone="card" onPress={() => push({ name: 'link' })}>
              Coller un lien
            </Button>
            {activeFilters(filters).length > 0 && <Button onPress={clearFilters}>Enlever les filtres</Button>}
          </EmptyState>
        )}
      </div>
    </Screen>
  );
}
