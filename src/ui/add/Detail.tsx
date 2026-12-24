import { needsKey } from '../ai.ts';
import styles from './Add.module.css';
import { analyseText } from './analyse.ts';
import { ActionList } from './FoodRow.tsx';
import { Gallery, Photo } from './Photos.tsx';

const enough = (query: string) => (query.match(/\p{L}/gu)?.length ?? 0) >= 3;
/** Une phrase, ou un nom de plusieurs mots : l'IA y répond souvent mieux que la recherche. */
export const isPhrase = (query: string) => (query.match(/[\p{L}\p{N}]+/gu)?.length ?? 0) > 1;

/** « Détailler avec l'IA », dès trois lettres (I4) : en tête pour une phrase, sinon sous les résultats. */
export function Detail({ query }: { query: string }) {
  if (!enough(query)) return null;
  return <ActionList label="Détailler avec l'IA" icon="spark" onPress={() => needsKey() && void analyseText(query)} />;
}

/** La photo que le texte accompagne en note (I5). */
export function PhotoNote({ query }: { query: string }) {
  if (!enough(query)) return null;
  return (
    <div className={styles.note}>
      <p>Ou une photo, avec ce texte en note :</p>
      <div className={styles.pair}>
        <Photo note={query} />
        <Gallery note={query} />
      </div>
    </div>
  );
}
