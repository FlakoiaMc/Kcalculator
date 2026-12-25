import { activeFilters } from '../../../core/recipeSearch.ts';
import { cx, Icon, SearchField } from '../../kit/index.ts';
import { openSheet } from '../../nav.ts';
import { setQuery, useChoice, useFilters } from '../choice.ts';
import styles from './Search.module.css';

/** Le champ des recettes et le bouton des filtres. `typing` : clavier ouvert dès l'arrivée de l'écran. */
export function SearchBar({ typing }: { typing: boolean }) {
  const query = useChoice((state) => state.query);
  return (
    <div className={styles.bar}>
      <div className={styles.field}>
        <SearchField value={query} onChange={setQuery} label="Chercher une recette" hint="Plat, ingrédient, envie" autoFocus={typing} />
      </div>
      <FilterButton />
    </div>
  );
}

/** Ouvre la feuille Filtres et dit combien sont allumés (R20). */
export function FilterButton() {
  const count = activeFilters(useFilters()).length;
  return (
    <button
      type="button"
      className={cx(styles.filters, count > 0 && styles.on)}
      aria-label={count ? `Filtres, ${count} en cours` : 'Filtres'}
      onClick={() => openSheet({ name: 'filters' })}
    >
      <Icon name="settings" size={22} />
      {count > 0 && (
        <span className={styles.count} aria-hidden="true">
          {count}
        </span>
      )}
    </button>
  );
}
