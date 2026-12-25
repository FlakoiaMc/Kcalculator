import { plural } from '../../../core/format.ts';
import { newRecipe } from '../../add/add.ts';
import { Button, Card, Line } from '../../kit/index.ts';
import { loadLibrary, useLibrary } from '../../library.ts';
import { toast } from '../../toast.ts';
import styles from './Tab.module.css';

/** Hors ligne, loadLibrary attend en silence : le bouton, lui, répond. */
const retry = () => (navigator.onLine ? void loadLibrary() : toast('Pas de réseau.'));

/** Où en est la bibliothèque, tant qu'il lui manque des lettres (R8). */
export function Arrival() {
  const { state, letters, tables } = useLibrary();
  // Au lancement, celle de l'iPhone se relit en un instant : rien à dire.
  if (state === 'ready' || (state === 'loading' && !tables)) return null;
  return (
    <Card>
      <div className={styles.arrival}>
        {state === 'loading' ? (
          <>
            <p role="status">
              Les recettes arrivent : {letters} {plural(letters, 'lettre')} sur 26.
            </p>
            <Line ratio={letters / 26} tone="guide" />
          </>
        ) : (
          <>
            <p role="status">Les recettes se chargent une fois, avec du réseau.</p>
            <div className={styles.choices}>
              <Button onPress={retry}>Réessayer</Button>
              <Button onPress={() => void newRecipe('Nouvelle recette')}>Créer une recette</Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
