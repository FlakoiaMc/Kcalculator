import { needsKey } from '../ai.ts';
import { ActionRow, List } from '../kit/index.ts';
import styles from './Add.module.css';
import { analyseText } from './analyse.ts';
import { Photos } from './Photos.tsx';

const letters = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;

/** « Détailler avec l'IA », sous les résultats dès trois lettres (I4), et la photo que le texte accompagne en note (I5). */
export function Detail({ query }: { query: string }) {
  const text = query.trim();
  if (letters(text) < 3) return null;
  return (
    <>
      <List>
        <ActionRow label="Détailler avec l'IA" icon="spark" onPress={() => needsKey() && void analyseText(text)} />
      </List>
      <div className={styles.note}>
        <p>Ou une photo, avec ce texte en note :</p>
        <div className={styles.ways}>
          <Photos note={text} />
        </div>
      </div>
    </>
  );
}
