import { ORIGINS, type Origin } from '../../core/diet.ts';
import type { Pictured } from '../../core/picture.ts';
import { cx, Panel } from '../kit/index.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import styles from './Analysis.module.css';

const SOURCES: Record<Origin, { label: string; food: Pictured }> = {
  plant: { label: 'Végétal', food: { name: 'Pois chiches', key: 'chickpeas' } },
  fish: { label: 'Poisson', food: { name: 'Saumon', key: 'salmon' } },
  poultry: { label: 'Volaille', food: { name: 'Poulet', key: 'chicken' } },
  dairy: { label: 'Laitages', food: { name: 'Fromage', key: 'cheese' } },
  egg: { label: 'Œufs', food: { name: 'Œuf', key: 'egg' } },
  red_meat: { label: 'Viande rouge', food: { name: 'Bœuf', key: 'beef' } },
};

/** « D'où viennent tes protéines » (S19) : une barre en six parts, chacune avec son image si elle y tient, puis les pourcentages. */
export function OriginsCard({ parts }: { parts: Record<Origin, number> | null }) {
  return (
    <Panel className={styles.card!}>
      <h2 className={styles.title}>D'où viennent tes protéines</h2>
      {parts ? (
        <>
          <div className={styles.origins} aria-hidden="true">
            {ORIGINS.filter((origin) => parts[origin]).map((origin) => (
              <span key={origin} className={styles[origin]} style={{ flexGrow: parts[origin] }}>
                <FoodPicture food={SOURCES[origin].food} size={33} />
              </span>
            ))}
          </div>
          <ul className={styles.shares}>
            {ORIGINS.map((origin) => (
              <li key={origin}>
                <span className={cx(styles.key, styles[origin])} aria-hidden="true" />
                <strong>{parts[origin]}{'\u00a0'}%</strong> {SOURCES[origin].label}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className={styles.quiet}>Rien de noté ne dit d'où elles viennent.</p>
      )}
    </Panel>
  );
}
