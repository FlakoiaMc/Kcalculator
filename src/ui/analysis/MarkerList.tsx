import type { Marker, MarkerKey } from '../../core/diet.ts';
import type { Pictured } from '../../core/picture.ts';
import { Icon, Panel } from '../kit/index.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import styles from './Analysis.module.css';

const FOODS: Record<MarkerKey, Pictured> = {
  vegetable: { name: 'Épinards', key: 'spinach' },
  fruit: { name: 'Orange', key: 'orange' },
  legume: { name: 'Pois chiches', key: 'chickpeas' },
  whole_grain: { name: 'Quinoa', key: 'quinoa' },
  nut: { name: 'Amandes', key: 'almonds' },
  fish: { name: 'Saumon', key: 'salmon' },
  olive_oil: { name: "Huile d'olive", key: 'olive oil' },
  red_meat: { name: 'Bœuf', key: 'beef' },
  cold_cuts: { name: 'Jambon', key: 'bacon' },
};

/** Les neuf repères (S22), ceux qui sont atteints d'abord : une coche, sinon un cercle pointillé et le repère. Ce qui est, sans jugement. */
export function MarkerList({ markers }: { markers: readonly Marker[] }) {
  const sorted = markers.toSorted((a, b) => Number(!!b.reached) - Number(!!a.reached));
  return (
    <Panel className={styles.markers!}>
      <ul aria-label="Repères">
        {sorted.map(({ key, label, text, reached }) => (
          <li key={key}>
            {/* Une image et ses mots : VoiceOver les dit d'un trait. */}
            <div className={styles.marker} role="img" aria-label={`${label}, ${text}${reached ? ', repère atteint' : ''}`}>
              <FoodPicture food={FOODS[key]} size={32} />
              <span className={styles.what}>
                <span>{label}</span>
                <span className={styles.value}>{text}</span>
              </span>
              {reached ? (
                <span className={styles.reached} data-decor>
                  <Icon name="check" size={15} />
                </span>
              ) : (
                <span className={styles.missed} />
              )}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
