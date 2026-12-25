import { Switch } from '../../kit/index.ts';
import { openSheet } from '../../nav.ts';
import { FoodPicture } from '../../picture/FoodPicture.tsx';
import styles from './Filters.module.css';

/** Toujours écartés (partie 12). `key` : leur nom chez TheMealDB, pour l'image. */
const OUT = [
  { name: 'Oignon', key: 'onion' },
  { name: 'Ail', key: 'garlic' },
  { name: 'Échalote', key: 'shallots' },
  { name: 'Poireau', key: 'leek' },
];

/** « Low FODMAP strict », ce qu'il écarte, et la liste entière (R16, R20). */
export function Strict({ on, onChange }: { on: boolean; onChange: () => void }) {
  return (
    <section className={styles.strict}>
      <div className={styles.strictName}>
        <Switch label="Low FODMAP strict" inset checked={on} onChange={onChange} />
      </div>
      <div className={styles.foods}>
        <ul aria-label="Toujours écartés">
          {OUT.map((food) => (
            <li key={food.key}>
              <span className={styles.crossed}>
                <FoodPicture food={food} size={34} />
                <svg viewBox="0 0 50 50" aria-hidden="true">
                  <path d="M9 41 41 9" />
                </svg>
              </span>
              {food.name}
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => openSheet({ name: 'fodmap' })}>
          Liste
        </button>
      </div>
      <p>Même en petite quantité. Un ingrédient inconnu suffit à écarter la recette.</p>
    </section>
  );
}
