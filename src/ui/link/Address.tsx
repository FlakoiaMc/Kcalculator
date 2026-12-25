import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ask } from '../../ai/client.ts';
import { addressOf, readRecipe, type Refusal } from '../../ai/link.ts';
import type { LinkRecipe } from '../../db/links.ts';
import { newRecipe } from '../add/add.ts';
import { useOnline } from '../entry/online.ts';
import { showError } from '../errors.ts';
import { foodsNow, useFoodsNote } from '../foods.ts';
import { Button, Icon, IconButton, Panel, Screen } from '../kit/index.ts';
import { libraryNow, readLibrary } from '../library.ts';
import { currentDb } from '../live.ts';
import styles from './Link.module.css';

const OFFLINE = 'Pas de réseau. La page se lira à son retour.';

function subscribe(changed: () => void): () => void {
  document.addEventListener('visibilitychange', changed);
  return () => document.removeEventListener('visibilitychange', changed);
}

async function read(address: string, signal: AbortSignal) {
  await readLibrary(); // la table des ingrédients, pour passer du cru au servi (R23)
  return readRecipe(address, { ask, db: currentDb(), foods: foodsNow() ?? [], tables: libraryNow().tables, signal });
}

export const createByHand = () => void newRecipe('Nouvelle recette');

interface AddressProps {
  /** Tel que tapé : la saisie se retrouve au retour (D4). */
  typed: string;
  onType: (typed: string) => void;
  onRead: (recipe: LinkRecipe) => void;
}

/** L'adresse d'une page, puis sa lecture (R13, I22). */
export function Address({ typed, onType, onRead }: AddressProps) {
  const [problem, setProblem] = useState<Refusal | null>(null);
  /** L'adresse en cours de lecture. */
  const [reading, setReading] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const online = useOnline();
  const preparing = useFoodsNote();
  // iOS coupe l'appel quand l'appli passe derrière : il repart à son retour.
  const shown = useSyncExternalStore(subscribe, () => !document.hidden);

  useEffect(() => {
    if (!reading || !shown) return;
    const call = new AbortController();
    read(reading, call.signal)
      .then((result) => {
        if (call.signal.aborted) return;
        setReading(null);
        if ('recipe' in result) onRead(result.recipe);
        else setProblem(result);
      })
      .catch((error) => {
        if (call.signal.aborted) return;
        setReading(null);
        showError(error);
      });
    return () => call.abort();
  }, [reading, shown]);

  const type = (text: string) => {
    setProblem(null);
    onType(text);
  };
  const start = () => {
    const address = addressOf(typed);
    setProblem(address ? null : { text: "Ce n'est pas l'adresse d'une page.", again: false });
    setReading(address);
  };
  const paste = async () => {
    try {
      type((await navigator.clipboard.readText()).trim());
    } catch {
      field.current?.focus(); // refusé : l'adresse se colle dans le champ
    }
  };

  if (reading)
    return (
      <Screen title="Coller un lien">
        <Panel className={styles.reading}>
          <span className={styles.sign} data-decor>
            <Icon name="link" size={36} />
          </span>
          <p className={styles.lead} role="status">
            Claude lit la page…
          </p>
          <p className={styles.quiet}>{new URL(reading).hostname}</p>
        </Panel>
        <Button wide onPress={() => setReading(null)}>
          Annuler
        </Button>
      </Screen>
    );

  const ready = online && !preparing;
  return (
    <Screen title="Coller un lien">
      <div>
        <div className={styles.address}>
          <Icon name="link" size="1.2rem" />
          <input
            ref={field}
            type="url"
            inputMode="url"
            aria-label="Adresse de la recette"
            placeholder="https://…"
            enterKeyHint="go"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={typed}
            onChange={({ target }) => type(target.value)}
            onKeyDown={({ key, currentTarget }) => {
              if (key !== 'Enter') return;
              currentTarget.blur();
              if (ready && typed.trim()) start();
            }}
          />
          {typed ? (
            <IconButton label="Effacer" icon="close" onPress={() => (type(''), field.current!.focus())} />
          ) : (
            <Button small onPress={() => void paste()}>
              Coller
            </Button>
          )}
        </div>
        <p className={styles.note} role="status">
          {problem?.text ?? (online ? preparing : OFFLINE)}
        </p>
      </div>
      <Button tone="primary" wide disabled={!ready || !typed.trim()} onPress={start}>
        {problem?.again ? 'Réessayer' : 'Lire la page'}
      </Button>
      {(problem || !online) && (
        <Button wide icon="edit" onPress={createByHand}>
          Créer à la main
        </Button>
      )}
      <p className={styles.quiet}>Claude lit les ingrédients, l'appli compte les calories. Rien ne s'enregistre sans ton accord.</p>
    </Screen>
  );
}
