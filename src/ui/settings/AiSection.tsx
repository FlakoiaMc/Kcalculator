import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AiError, aiMessage, checkKey, MODELS, modelsFrom, type AiModels, type Model } from '../../ai/client.ts';
import { readKey, removeKey, saveKey, useHasKey } from '../../ai/key.ts';
import { readState, writeState } from '../../db/state.ts';
import { showError } from '../errors.ts';
import { Button, Card, List, Section, SelectField } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import styles from './AiSection.module.css';
import shared from './settings.module.css';

const OPTIONS = Object.entries(MODELS).map(([value, label]) => ({ value: value as Model, label }));

/** La clé et les modèles (I1, I2), une section de Réglages. */
export function AiSection() {
  return (
    <Section title="Photo et texte">
      <KeyCard />
      <Models />
    </Section>
  );
}

function KeyCard() {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const stored = useHasKey();
  const [typed, setTyped] = useState('');
  /** Le champ est ouvert alors qu'une clé est gardée : elle reste jusqu'à ce que la nouvelle soit vérifiée. */
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ text: string; refused?: boolean }>();

  const typing = (!stored || editing) && !outcome?.refused;
  const key = typed.trim();

  const verify = async () => {
    if (busy || (typing && !key)) return;
    setBusy(true);
    setOutcome(undefined);
    const keep = () => {
      if (typing) saveKey(key);
      setTyped('');
      setEditing(false);
    };
    try {
      await checkKey(typing ? key : readKey()!);
      keep();
      setOutcome({ text: 'Clé vérifiée.' });
    } catch (error) {
      if (!(error instanceof AiError)) showError(error);
      const reason = error instanceof AiError ? error.reason : undefined;
      if (reason === 'no_credit') keep(); // la clé est bonne, il ne manque que le crédit
      setOutcome({ text: aiMessage(error), refused: reason === 'key_refused' });
    } finally {
      setBusy(false);
    }
  };
  const change = () => {
    flushSync(() => {
      setTyped('');
      setEditing(true);
      setOutcome(undefined);
    });
    input.current?.focus(); // dans le geste, sinon iOS n'ouvre pas le clavier
  };
  const remove = () => {
    removeKey();
    setTyped('');
    setEditing(false);
    setOutcome(undefined);
  };

  return (
    <Card>
      <div className={styles.body}>
        {typing && (
          <div className={styles.field}>
            <label htmlFor={id}>Clé Claude</label>
            <input
              ref={input}
              id={id}
              className={styles.input}
              type="password"
              placeholder="sk-ant-…"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={typed}
              onChange={({ target }) => setTyped(target.value)}
              onKeyDown={(event) => event.key === 'Enter' && void verify()}
            />
          </div>
        )}
        <div role="status" className={styles.status}>
          {busy ? <p>Vérification…</p> : outcome ? <p>{outcome.text}</p> : !typing && <p>Clé enregistrée sur cet iPhone.</p>}
        </div>
        <div className={styles.actions}>
          {outcome?.refused ? (
            <Button onPress={change}>Modifier la clé</Button>
          ) : (
            <Button disabled={busy || (typing && !key)} onPress={() => void verify()}>
              Vérifier
            </Button>
          )}
          {stored && (
            <Button disabled={busy} onPress={remove}>
              Retirer la clé
            </Button>
          )}
        </div>
        <p>Fixe un plafond de dépense avant de t'en servir&nbsp;: chaque analyse est facturée par Anthropic.</p>
        <p className={shared.quiet}>
          Une photo ou une phrase part chez Anthropic, qui la garde jusqu'à 30 jours, davantage si un contrôle de sécurité la
          signale. Elle n'entraîne aucun modèle sans ton accord.
        </p>
      </div>
      <div className={shared.links}>
        <a className={shared.link} href="https://platform.claude.com/spending/spend-limits" target="_blank" rel="noreferrer">
          Fixer un plafond de dépense
        </a>
        <a className={shared.link} href="https://platform.claude.com/keys/api-keys" target="_blank" rel="noreferrer">
          Créer une clé
        </a>
      </div>
    </Card>
  );
}

function Models() {
  const models = useLive(async (db) => modelsFrom(await readState(db, 'ai.model')), []);
  if (!models) return null;
  const choose = (usage: keyof AiModels) => (model: Model) =>
    write(async (tx) => writeState(tx, 'ai.model', { ...modelsFrom(await readState(tx, 'ai.model')), [usage]: model }));
  return (
    <div className={styles.models}>
      <List label="Modèles">
        <SelectField label="Photo et étiquette" value={models.photo} options={OPTIONS} onChange={choose('photo')} />
        <SelectField label="Texte" value={models.text} options={OPTIONS} onChange={choose('text')} />
      </List>
    </div>
  );
}
