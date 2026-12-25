import { Icon } from '../../kit/index.ts';
import { push } from '../../nav.ts';
import { setQuery } from '../choice.ts';
import { FilterButton } from '../results/SearchBar.tsx';
import styles from './Tab.module.css';

/** Une nouvelle recherche ; les filtres, que le bouton compte à côté, restent. */
const search = () => {
  setQuery('');
  push({ name: 'results' });
};

/** La recherche et les filtres (R7). Le champ n'en a que l'air : le toucher ouvre les résultats, clavier ouvert. */
export const SearchBar = () => (
  <div className={styles.search}>
    <button type="button" className={styles.field} onClick={search}>
      <Icon name="search" size={21} />
      Plat, ingrédient, envie
    </button>
    <FilterButton />
  </div>
);
