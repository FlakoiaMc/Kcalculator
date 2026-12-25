import { activeFilters, withoutFilter, type Filters } from '../../../core/recipeSearch.ts';
import { Icon } from '../../kit/index.ts';
import { ignoreDoubleTap } from '../../kit/press.ts';
import { setFilters } from '../choice.ts';
import styles from './Results.module.css';
import { chipText } from './words.ts';

/** Une puce par filtre allumé ; la toucher l'enlève (R20). */
export function Chips({ filters, remaining }: { filters: Filters; remaining: number | null }) {
  const active = activeFilters(filters);
  if (!active.length) return null;
  return (
    <ul className={styles.chips} aria-label="Filtres en cours">
      {active.map((key) => {
        const text = chipText(key, filters, remaining);
        const remove = () => {
          ignoreDoubleTap(); // la puce suivante vient sous le doigt
          setFilters(withoutFilter(filters, key));
        };
        return (
          <li key={key}>
            <button type="button" className={styles.chip} aria-label={`Enlever le filtre ${text}`} onClick={remove}>
              {text}
              <Icon name="close" size={16} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
