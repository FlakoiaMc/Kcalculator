import { useMemo, useState } from 'react';
import { activeFilters, applyFilters, sortCards } from '../../core/recipeSearch.ts';
import { feasible, type Feasible } from '../../core/stock.ts';
import { openStock } from '../fridge/actions.ts';
import { FeasibleCard, type Candidate } from '../fridge/FeasibleCard.tsx';
import styles from '../fridge/Fridge.module.css';
import { Button, EmptyState, IconButton, Screen, Section } from '../kit/index.ts';
import { useLibrary } from '../library.ts';
import { openSheet } from '../nav.ts';
import { clearFilters, useFilterContext, useFilters } from '../recipes/choice.ts';
import { Arrival } from '../recipes/tab/Arrival.tsx';
import { TabDock } from '../TabBar.tsx';

/** Ce qui se cuisine sans courses, puis avec une ou deux (F6, F7). */
export function FeasibleScreen() {
  const { cards, byRef, state } = useLibrary(true);
  const filters = useFilters();
  const context = useFilterContext();
  const found = useMemo(() => {
    if (!context) return undefined;
    const items = sortCards(applyFilters(cards, filters, context), 'relevance').flatMap((card): Candidate[] => {
      const dish = byRef.get(card.ref);
      // Une version low FODMAP est un autre plat : c'est son remplaçant qui peut manquer (F7).
      const lines = card.changes.length ? dish?.adapted?.version.dish.lines : dish?.lines;
      return dish && lines ? [{ card, dish, lines }] : [];
    });
    return feasible(items, context.stock);
  }, [cards, byRef, filters, context]);

  const ready = found?.filter(({ missing }) => !missing.length) ?? [];
  const nearly = found?.slice(ready.length) ?? [];
  return (
    <Screen
      title="Avec mon frigo"
      action={<IconButton label="Filtres" icon="settings" tone="top" onPress={() => openSheet({ name: 'filters' })} />}
      floating={<TabDock />}
    >
      <Arrival />
      {ready.length > 0 && (
        <Section title="Tout est là" aside="placards compris">
          <Dishes found={ready} asked={filters.categories} />
        </Section>
      )}
      {nearly.length > 0 && (
        <Section title="Il manque 1 ou 2 choses">
          <Dishes found={nearly} asked={filters.categories} />
        </Section>
      )}
      {found?.length === 0 && state !== 'loading' && (cards.length > 0 || state === 'ready') && (
        <EmptyState text="Rien de faisable avec ça.">
          <Button tone="card" onPress={() => openStock({ place: 'cupboard' })}>
            Compléter mes placards
          </Button>
          {activeFilters(filters).length > 0 && <Button onPress={clearFilters}>Enlever les filtres</Button>}
        </EmptyState>
      )}
    </Screen>
  );
}

/** Chaque carte charge ses images : on en montre un paquet, la suite à la demande. */
const PACK = 20;

function Dishes({ found, asked }: { found: readonly Feasible<Candidate>[]; asked: Parameters<typeof FeasibleCard>[0]['asked'] }) {
  const [shown, setShown] = useState(PACK);
  return (
    <div className={styles.list}>
      <ul className={styles.list}>
        {found.slice(0, shown).map((one) => (
          <FeasibleCard key={one.item.card.ref} found={one} asked={asked} />
        ))}
      </ul>
      {found.length > shown && (
        <Button wide tone="card" onPress={() => setShown(shown + PACK)}>
          Voir plus
        </Button>
      )}
    </div>
  );
}
