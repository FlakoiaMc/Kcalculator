import { AddButton } from '../AddButton.tsx';
import { hide } from '../kit/hide.ts';
import { IconButton, Page, useGone } from '../kit/index.ts';
import { useLibrary } from '../library.ts';
import { push } from '../nav.ts';
import { Arrival } from '../recipes/tab/Arrival.tsx';
import { FridgeCard } from '../recipes/tab/FridgeCard.tsx';
import { SearchBar } from '../recipes/tab/SearchBar.tsx';
import { Suggestions } from '../recipes/tab/Suggestions.tsx';
import styles from '../recipes/tab/Tab.module.css';

/** L'onglet Recettes (R7) : chercher, scanner le frigo, puis ce que l'appli propose aujourd'hui. Défilé, la recherche reste en haut. */
export function Recipes() {
  useLibrary(true);
  const [top, gone] = useGone();
  return (
    <Page
      title="Recettes"
      action={
        <span className={styles.star}>
          <IconButton label="Mes recettes" icon="star" tone="top" onPress={() => push({ name: 'mine' })} />
        </span>
      }
      band={{ content: <SearchBar />, shown: gone }}
      floating={<AddButton />}
    >
      <div className={styles.tab}>
        <div ref={top} className={styles.top}>
          {/* Le bandeau porte la même recherche : une seule des deux répond. */}
          <div data-gauge {...hide(gone)}>
            <SearchBar />
          </div>
          <FridgeCard />
        </div>
        <Arrival />
        <Suggestions />
      </div>
    </Page>
  );
}
