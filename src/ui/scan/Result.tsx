import { useEffect, useState, type ReactNode } from 'react';
import { waitForProduct } from '../../db/analysis.ts';
import { addPending } from '../../db/products.ts';
import { OffError } from '../../off/client.ts';
import { lookup, type Lookup } from '../../off/lookup.ts';
import { showError } from '../errors.ts';
import { Button } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import { push, useNav } from '../nav.ts';
import { chooseFood, createWithCode, leaveScanner, readLabel } from './add.ts';
import { Found, type FoundProps } from './Found.tsx';
import styles from './Scan.module.css';

type Answer = Lookup | { found: 'busy'; retryIn: number };

interface ResultProps extends Omit<FoundProps, 'foodId' | 'onLabel'> {
  code: string;
  layerId: number;
}

/** Le code lu, cherché dans l'ordre de P3, et ce qu'on peut en faire. `code` est normalisé. */
export function Result({ code, layerId, ...actions }: ResultProps) {
  const [answer, setAnswer] = useState<Answer>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setAnswer(undefined);
    ask(code).then((next) => current && setAnswer(next), showError);
    return () => {
      current = false;
    };
  }, [code, attempt]);

  const line = useNav(({ layers }) => {
    const layer = layers.find(({ id }) => id === layerId);
    return layer?.kind === 'screen' && layer.screen.name === 'scanner' ? layer.screen : undefined;
  });
  const lineId = line?.replaceLineId ?? 0;
  /** La ligne à compléter n'a encore ni aliment ni valeurs. */
  const empty = useLive(
    async (db) => !!(await db.get('SELECT 1 FROM entry_line WHERE id = ? AND food_id IS NULL AND kcal IS NULL', [lineId])),
    [lineId],
  );
  const [waiting, setWaiting] = useState(false);

  if (!answer) return <Message code={code} text="Recherche du produit…" />;
  if (answer.found === 'food') return <Found foodId={answer.foodId} onLabel={() => readLabel(layerId, code)} {...actions} />;

  const { replacing, saving, onAdd } = actions;
  const pending = (more: boolean) => onAdd((tx, entryId) => addPending(tx, entryId, code), `Produit ${code}`, more);
  const create = (
    <Button tone="card" wide onPress={() => createWithCode(layerId, code)}>
      Créer
    </Button>
  );
  const label = (
    <Button tone="card" wide icon="label" onPress={() => readLabel(layerId, code)}>
      Lire l'étiquette
    </Button>
  );
  const choose = (
    <Button tone="card" wide onPress={() => chooseFood(layerId)}>
      Choisir un aliment
    </Button>
  );
  /** Le code s'écrit sur la ligne, au poids déjà noté (I11, P8) : les valeurs suivront. */
  const wait = async () => {
    setWaiting(true);
    try {
      await write((tx) => waitForProduct(tx, lineId, code));
    } catch {
      return setWaiting(false); // write() a déjà montré l'erreur
    }
    leaveScanner(layerId);
    if (line?.entryId) push({ name: 'entry', entryId: line.entryId, lineId });
  };
  // Une ligne qui a des valeurs les garde : un produit à venir ne la remplace pas.
  const later = (!replacing || empty) && (
    <Button tone="card" wide disabled={saving || waiting} onPress={() => (replacing ? void wait() : pending(false))}>
      Plus tard
    </Button>
  );

  switch (answer.found) {
    case 'store':
      return (
        <Message code={code} text="Ce code est propre au magasin.">
          {label}
          {create}
          {choose}
        </Message>
      );
    case 'unknown':
      return (
        <Message code={code} text="Produit inconnu d'Open Food Facts.">
          {label}
          {create}
          {choose}
          {later}
        </Message>
      );
    case 'busy':
      return (
        <Message code={code} text={`Trop de recherches d'un coup. Réessaie dans ${answer.retryIn} s.`}>
          <Button tone="card" wide onPress={() => setAttempt(attempt + 1)}>
            Réessayer
          </Button>
          {later}
        </Message>
      );
    case 'offline':
      if (replacing && !empty) return <Message code={code} text="Pas de réseau.">{choose}</Message>;
      if (replacing)
        return (
          <Message code={code} text="Pas de réseau. Les valeurs suivront, au poids déjà noté.">
            {choose}
            <Button tone="primary" wide disabled={waiting} onPress={() => void wait()}>
              Remplacer
            </Button>
          </Message>
        );
      return (
        <Message code={code} text="Pas de réseau. Produit noté, valeurs à venir.">
          <Button tone="card" wide disabled={saving} onPress={() => pending(true)}>
            Et un autre
          </Button>
          <Button tone="primary" wide disabled={saving} onPress={() => pending(false)}>
            Ajouter
          </Button>
        </Message>
      );
  }
}

/** Une panne d'Open Food Facts se traite comme une absence de réseau : le code se note, les valeurs suivront. */
async function ask(code: string): Promise<Answer> {
  try {
    return await lookup(code);
  } catch (error) {
    if (!(error instanceof OffError)) throw error;
    return error.reason === 'busy' ? { found: 'busy', retryIn: error.retryIn ?? 60 } : { found: 'offline' };
  }
}

function Message({ code, text, children }: { code: string; text: string; children?: ReactNode }) {
  return (
    <>
      <div>
        <h2 className={styles.title} role="status">
          {text}
        </h2>
        <p className={styles.quiet}>Code {code}</p>
      </div>
      <div className={styles.actions}>{children}</div>
    </>
  );
}
