import { useMemo, useState } from 'react';
import type { RecipeCard } from '../../core/recipeSearch.ts';
import type { StockItem } from '../../db/stock.ts';
import { Button, Card, Icon } from '../kit/index.ts';
import { remove } from './actions.ts';
import styles from './Fridge.module.css';

/** Cent aliments y sont d'office : les plus cuisinés suffisent à voir, les autres sont à un toucher. */
const FIRST = 12;

/** « Toujours dans mes placards » (F5) : des pastilles, à retirer ou à compléter. `cards` : les recettes, qui disent lesquelles servent le plus. */
export function Cupboards({ items, cards, onAdd }: { items: readonly StockItem[]; cards: readonly RecipeCard[]; onAdd: () => void }) {
  const [all, setAll] = useState(false);
  const uses = useMemo(() => {
    const count = new Map<string | null, number>();
    for (const { bases } of cards) for (const base of new Set(bases)) count.set(base, (count.get(base) ?? 0) + 1);
    return count;
  }, [cards]);
  const sorted = items.toSorted((a, b) => (uses.get(b.key) ?? 0) - (uses.get(a.key) ?? 0) || a.name.localeCompare(b.name, 'fr'));
  const hidden = sorted.length - FIRST;
  return (
    <Card>
      <section className={styles.cupboards} aria-label="Toujours dans mes placards">
        <h2>Toujours dans mes placards</h2>
        <p>Jamais comptés comme manquants. Le sel, le poivre et l'eau y sont toujours.</p>
        <div className={styles.chips}>
          {(all ? sorted : sorted.slice(0, FIRST)).map(({ key, name }) => (
            <button key={key} type="button" className={styles.chip} aria-label={`Retirer ${name} des placards`} onClick={() => void remove({ place: 'cupboard', key }, name)}>
              <span>
                {name}
                <Icon name="close" size={13} />
              </span>
            </button>
          ))}
          <button type="button" className={`${styles.chip} ${styles.more}`} aria-label="Ajouter un aliment aux placards" onClick={onAdd}>
            <span>
              <Icon name="plus" size={17} />
            </span>
          </button>
        </div>
        {!all && hidden > 0 && (
          <Button wide onPress={() => setAll(true)}>
            {hidden === 1 ? "Voir l'autre" : `Voir les ${hidden} autres`}
          </Button>
        )}
      </section>
    </Card>
  );
}
