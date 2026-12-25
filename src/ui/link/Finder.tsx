import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { PER } from '../../core/foodForm.ts';
import { fmtKcal } from '../../core/format.ts';
import { search, stateOf } from '../../core/search.ts';
import { FoodList, FoodRow } from '../add/FoodRow.tsx';
import { searchable } from '../add/results.ts';
import { useFoods } from '../foods.ts';
import { Button, EmptyState, SearchField } from '../kit/index.ts';
import styles from './Link.module.css';

const MOST = 8;

/**
 * L'aliment d'un ingrédient, cherché sous sa ligne (A8) : rien n'est encore en base, la feuille d'ajout n'aurait nulle part où le ranger.
 * Son poids est cru : les aliments cuits passent après.
 */
export function Finder({ name, onPick, onClose }: { name: string; onPick: (foodId: number) => void; onClose: () => void }) {
  const finder = useRef<HTMLLIElement>(null);
  const [query, setQuery] = useState(name);
  const asked = useDeferredValue(query);
  const foods = useFoods();
  const found = useMemo(() => {
    const hits = foods && searchable(asked) ? search(asked, foods, 5 * MOST).map(({ item }) => item) : [];
    const cooked = (label: string) => Number(stateOf(label) === 'cuit');
    return hits.toSorted((a, b) => cooked(a.label) - cooked(b.label)).slice(0, MOST);
  }, [foods, asked]);
  // L'ingrédient en haut de l'écran, ses résultats dessous : le clavier couvrirait le reste.
  useEffect(() => {
    const scroller = finder.current!.closest('[data-scroll]')!;
    scroller.scrollTop += finder.current!.previousElementSibling!.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8;
  }, []);
  return (
    <li ref={finder} className={styles.finder}>
      <SearchField value={query} onChange={setQuery} />
      {found.length > 0 && (
        <FoodList>
          {found.map(({ id, name, label, brand, basis, kcal }) => (
            <FoodRow key={id} name={name} state={stateOf(label)} brand={brand} per={`${fmtKcal(kcal)} pour ${PER[basis]}`} onPress={() => onPick(id)} />
          ))}
        </FoodList>
      )}
      {!found.length && searchable(asked) && <EmptyState text={`Rien pour “${asked.trim()}”.`} />}
      <Button wide onPress={onClose}>
        Laisser comme avant
      </Button>
    </li>
  );
}
