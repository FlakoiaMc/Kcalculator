import { useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { AiError, aiMessage, checkKey, MODELS, modelsFrom, type AiModels, type Model } from '../../ai/client.ts';
import { readKey, removeKey, saveKey, useHasKey } from '../../ai/key.ts';
import { AI_USE, aiUseFrom, type AiUse } from '../../ai/options.ts';
import { readState, writeState } from '../../db/state.ts';
import { showError } from '../errors.ts';
import { Button, Card, Icon, List, Medallion, Section, SelectField, Switch, type IconName } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import styles from './AiSection.module.css';
import shared from './settings.module.css';

const OPTIONS = Object.entries(MODELS).map(([value, label]) => ({ value: value as Model, label }));

/** Claude : la clé (I1), ce qu'on lui confie (I17, I18), les modèles (I2). Une section de Réglages ; `children` se place sous la clé. */
export function AiSection({ children }: { children?: ReactNode }) {
  return (
    <Section title="Claude">
      <KeyCard />
      {children && <div className={styles.after}>{children}</div>}
      <Uses />
      <Models />
      <Leaving />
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
        <div className={styles.head}>
          <Medallion icon="key" />
          <div>
            {typing ? (
              <label htmlFor={id} className={styles.name}>
                Clé Claude
              </label>
            ) : (
              <p className={styles.name}>Clé Claude</p>
            )}
            <div role="status" className={shared.quiet}>
              {busy ? <p>Vérification…</p> : outcome ? <p>{outcome.text}</p> : !typing && <p>Clé enregistrée sur cet iPhone.</p>}
            </div>
          </div>
        </div>
        {typing && (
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
        )}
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
        <div className={styles.links}>
          <Go to="https://platform.claude.com/spending/spend-limits">Fixer un plafond de dépense</Go>
          <Go to="https://platform.claude.com/keys/api-keys">Créer une clé</Go>
        </div>
      </div>
    </Card>
  );
}

/** Hors de l'appli : Safari s'ouvre par-dessus. */
function Go({ to, children }: { to: string; children: string }) {
  return (
    <a className={styles.go} href={to} target="_blank" rel="noreferrer">
      {children}
      <Icon name="next" size={18} />
    </a>
  );
}

/** Ce qui sort de l'iPhone (partie 16). */
function Leaving() {
  return (
    <div className={styles.after}>
      <Card>
        <div className={styles.body}>
          <Fact icon="camera">
            Une photo, même de ton frigo, une phrase, l'adresse ou les étapes d'une recette partent chez Anthropic, qui les garde
            jusqu'à 30 jours, davantage si un contrôle de sécurité les signale. Elles n'entraînent aucun modèle sans ton accord.
          </Fact>
          <Fact icon="label">
            Quand tu corriges un repas, ou pour reconnaître ses aliments, leurs noms et leurs quantités partent aussi. Jamais tes
            calories, ni la date.
          </Fact>
        </div>
      </Card>
    </div>
  );
}

function Fact({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <div className={styles.head}>
      <Medallion icon={icon} />
      <p className={shared.quiet}>{children}</p>
    </div>
  );
}

const USES: { usage: keyof AiUse; icon: IconName; label: string; why: string }[] = [
  {
    ...{ usage: 'text', icon: 'edit', label: 'Améliorer la dictée avec Claude' },
    why: "Éteint, l'iPhone lit ta phrase seul, sans réseau, et rien ne part.",
  },
  {
    ...{ usage: 'check', icon: 'camera', label: 'Vérifier chaque photo' },
    why: "Deux lectures au lieu d'une\u00a0: plus juste, deux fois plus cher.",
  },
];

/** Les deux options. Une photo et une étiquette, elles, passent toujours par Claude. */
function Uses() {
  const use = useLive(async (db) => aiUseFrom(await readState(db, AI_USE)), []);
  if (!use) return null;
  const set = (usage: keyof AiUse) => (on: boolean) =>
    write(async (tx) => writeState(tx, AI_USE, { ...aiUseFrom(await readState(tx, AI_USE)), [usage]: on }));
  return (
    <div className={`${styles.after} ${styles.uses}`}>
      <List label="Ce que fait Claude">
        {USES.map(({ usage, icon, label, why }) => (
          <li key={usage}>
            <div className={shared.toggle}>
              <span className={styles.icon}>
                <Medallion icon={icon} />
              </span>
              <Switch label={label} checked={use[usage]} onChange={set(usage)} />
            </div>
            <p className={shared.why}>{why}</p>
          </li>
        ))}
      </List>
    </div>
  );
}

function Models() {
  const models = useLive(async (db) => modelsFrom(await readState(db, 'ai.model')), []);
  if (!models) return null;
  const choose = (usage: keyof AiModels) => (model: Model) =>
    write(async (tx) => writeState(tx, 'ai.model', { ...modelsFrom(await readState(tx, 'ai.model')), [usage]: model }));
  return (
    <div className={styles.after}>
      <List label="Modèles">
        <SelectField label="Photo, frigo et étiquette" value={models.photo} options={OPTIONS} onChange={choose('photo')} />
        <SelectField label="Texte, traduction et lien" value={models.text} options={OPTIONS} onChange={choose('text')} />
      </List>
    </div>
  );
}
