import { useAiText } from '../ai.ts';
import styles from './Add.module.css';
import { analyseText, readPhrase } from './analyse.ts';
import { ActionList } from './FoodRow.tsx';
import { Gallery, Photo } from './Photos.tsx';

export const enough = (query: string) => (query.match(/\p{L}/gu)?.length ?? 0) >= 3;
/** Une phrase, ou un nom de plusieurs mots : l'IA y répond souvent mieux que la recherche. */
export const isPhrase = (query: string) => (query.match(/[\p{L}\p{N}]+/gu)?.length ?? 0) > 1;

/**
 * « Détailler avec Claude », dès trois lettres (I4) : en tête pour une phrase, sinon après les plats, ou sous les résultats (A18). Sans
 * Claude, une phrase se lit sur l'iPhone (A16) ; un nom seul, la recherche y a déjà répondu.
 */
export function Detail({ query }: { query: string }) {
  const { on } = useAiText();
  if (!enough(query)) return null;
  if (on) return <ActionList label="Détailler avec Claude" icon="spark" onPress={() => void analyseText(query)} />;
  return isPhrase(query) && <ActionList label="Lire la phrase" icon="edit" onPress={() => void readPhrase(query)} />;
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
