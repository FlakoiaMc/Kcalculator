import { AI_USE, aiUseFrom, type AiUse } from '../../ai/options.ts';
import { readState, writeState } from '../../db/state.ts';
import { useAiText } from '../ai.ts';
import { Button, List, Switch } from '../kit/index.ts';
import { write } from '../live.ts';
import styles from './Add.module.css';
import { analyseText, readPhrase } from './analyse.ts';
import { enough } from './Detail.tsx';

const setText = (text: boolean) =>
  write(async (tx) => writeState(tx, AI_USE, { ...aiUseFrom(await readState<Partial<AiUse>>(tx, AI_USE)), text }));

/** « Décrire », sous le champ : comment dicter, et qui lit la phrase (I17). */
export function Describe({ onSearch }: { onSearch: () => void }) {
  const { on, missing } = useAiText();
  return (
    <div className={styles.describe}>
      <p>Écris, ou dicte avec le micro du clavier.</p>
      <List>
        <Switch label="Améliorer avec Claude" checked={on} disabled={!!missing} onChange={setText} />
      </List>
      <p role="status">{missing || (on ? 'Claude trouve les aliments et leurs grammes.' : "L'appli lit la phrase sur l'iPhone. Rien ne part.")}</p>
      <Button tone="quiet" wide onPress={onSearch}>
        Revenir à la recherche
      </Button>
    </div>
  );
}

/** Le bouton dit qui lit la phrase. */
export function DescribeAction({ query }: { query: string }) {
  const { on } = useAiText();
  const text = query.trim();
  return (
    <Button tone="primary" wide icon={on ? 'spark' : 'edit'} disabled={!enough(text)} onPress={() => void (on ? analyseText : readPhrase)(text)}>
      {on ? 'Détailler avec Claude' : 'Lire la phrase'}
    </Button>
  );
}
