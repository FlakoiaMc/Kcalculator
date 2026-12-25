import { useEffect, useRef, useState } from 'react';
import type { Filters, RecipeCard, SortKey } from '../../../core/recipeSearch.ts';
import { Icon, Section, type IconName } from '../../kit/index.ts';
import { openSheet } from '../../nav.ts';
import { setSort, useChoice } from '../choice.ts';
import { ResultCard } from './ResultCard.tsx';
import styles from './Results.module.css';
import { recipesText } from './words.ts';

const SORTS: readonly { key: SortKey; label: string; icon: IconName }[] = [
  { key: 'relevance', label: 'Par pertinence', icon: 'search' },
  { key: 'kcal', label: 'Par calories', icon: 'flame' },
  { key: 'protein', label: 'Par protéines', icon: 'protein' },
  { key: 'minutes', label: 'Par temps', icon: 'clock' },
];

/** Combien il y en a, dans quel ordre, puis les cartes : celles qui passent telles quelles, et les versions low FODMAP (R17, R21). */
export function ResultList({ cards, filters, asked }: { cards: readonly RecipeCard[]; filters: Filters; asked: string }) {
  const sort = useChoice((state) => state.sort);
  const { shown, end } = usePacks(cards.length, JSON.stringify([asked, sort, filters]));
  const strict = filters.categories.includes('low_fodmap');
  const whole = cards.filter(({ changes }) => !changes.length).length;
  const grid = (some: readonly RecipeCard[]) =>
    some.length > 0 && (
      <ul className={styles.grid}>
        {some.map((card) => (
          <ResultCard key={card.ref} card={card} asked={filters.categories} />
        ))}
      </ul>
    );
  const choose = () =>
    openSheet({
      name: 'menu',
      title: 'Trier',
      actions: SORTS.map(({ key, label, icon }) => ({ label, icon: key === sort ? 'check' : icon, run: () => setSort(key) })),
    });
  const by = SORTS.find(({ key }) => key === sort)!.label;
  return (
    <>
      <div className={styles.head}>
        <p className={styles.count} role="status">
          {recipesText(cards.length)}
        </p>
        <button type="button" className={styles.sort} aria-label={`Trier : ${by}`} onClick={choose}>
          {by}
          <Icon name="down" size={15} />
        </button>
      </div>
      {strict && !whole && <p className={styles.none}>Aucune telle quelle.</p>}
      {grid(cards.slice(0, Math.min(shown, whole)))}
      {shown > whole && whole < cards.length && <Section title="En changeant 1 à 3 choses">{grid(cards.slice(whole, shown))}</Section>}
      {shown < cards.length && <div ref={end} />}
    </>
  );
}

const PACK = 40;

/** Quarante cartes, puis quarante de plus bien avant le bas. `asked` change : la liste est une autre, elle repart de quarante. */
function usePacks(total: number, asked: string) {
  const [state, setState] = useState({ asked, shown: PACK });
  if (state.asked !== asked) setState({ asked, shown: PACK });
  const end = useRef<HTMLDivElement>(null);
  const { shown } = state;
  useEffect(() => {
    const mark = end.current;
    if (!mark) return;
    const watcher = new IntersectionObserver(
      (entries) => entries.at(-1)!.isIntersecting && setState((old) => ({ ...old, shown: old.shown + PACK })),
      { root: mark.closest('[data-scroll]'), rootMargin: '0px 0px 1200px' },
    );
    watcher.observe(mark);
    return () => watcher.disconnect();
  }, [shown, total, asked]);
  return { shown, end };
}
