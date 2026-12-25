import { useDeferredValue, useLayoutEffect, useRef, useState } from 'react';
import { PER } from '../../core/foodForm.ts';
import { fmtKcal } from '../../core/format.ts';
import { search, stateOf } from '../../core/search.ts';
import { FoodList, FoodRow } from '../add/FoodRow.tsx';
import { searchable } from '../add/results.ts';
import { useFoods, useFoodsNote } from '../foods.ts';
import { IconButton, List, Row, SearchField, Section } from '../kit/index.ts';
import styles from './Fridge.module.css';

const MOST = 8;

interface FoodSearchProps {
  title: string;
  /** Le nouvel aliment prend la place d'un autre. */
  fixing?: boolean;
  /** Ce que Claude pensait aussi (I10) : en tête, à toucher pour chercher. */
  others?: readonly string[];
  /** Une fiche, ou un nom que la base n'a pas. */
  onPick: (food: number | string) => void;
  onClose: () => void;
}

/** Chercher un aliment (A8) sans quitter la liste. Choisi, le champ se vide pour le suivant ; c'est l'écran qui le ferme. */
export function FoodSearch({ title, fixing, others = [], onPick, onClose }: FoodSearchProps) {
  const block = useRef<HTMLElement>(null);
  const [query, setQuery] = useState('');
  const asked = useDeferredValue(query).trim();
  const foods = useFoods();
  const note = useFoodsNote();
  const hits = foods && searchable(asked) ? search(asked, foods, MOST) : [];

  // Dans le geste, sinon iOS n'ouvre pas le clavier ; puis le champ monte, et ses réponses tiennent au-dessus de lui.
  useLayoutEffect(() => {
    block.current!.querySelector('input')!.focus({ preventScroll: true });
    block.current!.scrollIntoView({ block: 'start' });
  }, []);

  const pick = (food: number | string) => {
    setQuery('');
    block.current!.querySelector('input')!.focus({ preventScroll: true });
    onPick(food);
  };
  return (
    <section ref={block} className={styles.search} aria-label={title}>
      <div className={styles.searchHead}>
        <h2>{title}</h2>
        <IconButton label="Fermer la recherche" icon="close" tone="fill" onPress={onClose} />
      </div>
      <SearchField value={query} onChange={setQuery} />
      {note && searchable(asked) && <p role="status">{note}</p>}
      {!asked && others.length > 0 && (
        <Section title="Peut-être plutôt">
          <List>
            {others.map((name) => (
              <Row key={name} title={name} icon="search" onPress={() => setQuery(name)} />
            ))}
          </List>
        </Section>
      )}
      {hits.length > 0 && (
        <FoodList>
          {hits.map(({ item }) => (
            <FoodRow
              key={item.id}
              name={item.name}
              state={stateOf(item.label)}
              brand={item.brand}
              per={`${fmtKcal(item.kcal)} pour ${PER[item.basis]}`}
              onPress={() => pick(item.id)}
            />
          ))}
        </FoodList>
      )}
      {searchable(asked) && (
        <List>
          <Row title={`${fixing ? 'Mettre' : 'Ajouter'} “${asked}”`} detail="Sans fiche : calories inconnues" icon="plus" onPress={() => pick(asked)} />
        </List>
      )}
    </section>
  );
}
