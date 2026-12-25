import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { dayTitle } from '../../core/day.ts';
import { fmt } from '../../core/format.ts';
import { openSheet, useNav } from '../nav.ts';
import { IconButton } from './Button.tsx';
import { cx } from './cx.ts';
import { Icon } from './Icon.tsx';
import { ignoreDoubleTap } from './press.ts';
import { echoesLeft, settled, typed, type Limits } from './typing.ts';
import styles from './Field.module.css';

/**
 * Montre tout de suite la valeur envoyée, sans attendre qu'elle revienne de la base. Si `send` rend la promesse de
 * write() et qu'elle échoue, la valeur d'avant revient : le panneau d'erreur est déjà affiché.
 */
export function useEcho<T>(received: T, send: (value: T) => unknown): [T, (value: T) => void] {
  const [state, setState] = useState<{ received: T; sent: readonly T[] }>({ received, sent: [] });
  if (state.received !== received) setState({ received, sent: echoesLeft(state.sent, received) });
  const { sent } = state;
  const change = (value: T) => {
    setState((old) => ({ ...old, sent: [...old.sent, value] }));
    void Promise.resolve(send(value)).catch(() => setState((old) => ({ ...old, sent: [] })));
  };
  return [sent.length ? sent[sent.length - 1]! : received, change];
}

/** Le geste retour emporte un champ sans qu'il perde le focus : il se range quand même. */
function useLastWord(settle: () => void): void {
  const onGone = useEffectEvent(settle);
  useEffect(() => () => onGone(), []);
}

/** Entrée ferme le clavier. */
const closeOnEnter = (event: KeyboardEvent<HTMLElement>) => {
  if (event.key === 'Enter') event.currentTarget.blur();
};

interface NumberInputProps extends Limits {
  id?: string;
  label?: string;
  /** null : inconnue, le champ montre « ? ». */
  value: number | null;
  onChange: (value: number | null) => void;
  decimals: number;
  className?: string | undefined;
}

/** Le champ seul. Il garde le texte tel que tapé, n'envoie que ce qui est valable, et se range en le quittant. */
export function NumberInput({ id, label, value, onChange, decimals, className, ...limits }: NumberInputProps) {
  const [text, setText] = useState<string>();
  const field = useRef<HTMLInputElement>(null);
  const before = useRef(value);
  const justFocused = useRef(false);
  const selectAll = (input: HTMLInputElement) => input.setSelectionRange(0, input.value.length);
  const send = (next: number | null | undefined) => {
    if (next !== undefined && next !== value) onChange(next);
  };
  const settle = () => {
    if (text !== undefined) send(settled(text, before.current, limits));
    setText(undefined);
  };
  useLastWord(settle);
  // Une écriture d'avant le toucher revient parfois après lui : le nombre change sous le curseur, et « 90 » s'y collerait au lieu de le remplacer.
  useLayoutEffect(() => {
    if (text !== undefined || document.activeElement !== field.current) return;
    before.current = value;
    selectAll(field.current!);
  }, [value]);
  return (
    <input
      ref={field}
      id={id}
      className={className}
      aria-label={label}
      inputMode={limits.integer ? 'numeric' : 'decimal'}
      enterKeyHint="done"
      autoComplete="off"
      placeholder={limits.optional ? '?' : undefined}
      value={text ?? (value === null ? '' : fmt(value, decimals))}
      onFocus={(event) => {
        before.current = value;
        justFocused.current = true;
        selectAll(event.target);
      }}
      onClick={({ currentTarget: input }) => {
        // Safari pose le curseur juste après le toucher qui donne le focus : on sélectionne à nouveau, derrière lui.
        // Sauf si un chiffre est déjà tapé : sélectionné, le suivant l'effacerait.
        const untouched = input.value;
        if (justFocused.current) setTimeout(() => input.value === untouched && selectAll(input));
        justFocused.current = false;
      }}
      onChange={(event) => {
        setText(event.target.value);
        send(typed(event.target.value, limits));
      }}
      onBlur={settle}
      onKeyDown={closeOnEnter}
    />
  );
}

interface FieldRowProps {
  label: string;
  /** Devant le nom : MacroDot. */
  leading?: ReactNode;
  /** Derrière la valeur : « kcal », « g ». */
  unit?: string;
  children: (id: string) => ReactNode;
}

/** Une rangée de formulaire, dans une List. Toucher n'importe où entre dans le champ ; en grand texte, il passe dessous. */
export function FieldRow({ label, leading, unit, children }: FieldRowProps) {
  const id = useId();
  return (
    <li className={styles.row}>
      <label className={styles.label} htmlFor={id}>
        {leading}
        {label}
      </label>
      <div className={styles.control}>
        {children(id)}
        {unit && (
          // Pas un second <label> : VoiceOver dirait « Calories kcal ».
          <span className={styles.unit} aria-hidden="true" onClick={() => document.getElementById(id)!.focus()}>
            {unit}
          </span>
        )}
      </div>
    </li>
  );
}

interface NumberFieldProps extends Limits {
  label: string;
  value: number | null;
  /** À chaque frappe valable. Peut rendre la promesse de write(). */
  onChange: (value: number | null) => unknown;
  unit?: string;
  leading?: ReactNode;
  decimals?: number;
}

/** « , » ou « . ». Vidé, il reprend la dernière valeur, ou devient inconnu si `optional`. */
export function NumberField({ label, value, onChange, unit, leading, decimals = 2, ...limits }: NumberFieldProps) {
  const [shown, change] = useEcho(value, onChange);
  return (
    <FieldRow label={label} leading={leading} {...(unit && { unit })}>
      {(id) => (
        <NumberInput id={id} className={styles.input} value={shown} onChange={change} decimals={decimals} {...limits} />
      )}
    </FieldRow>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => unknown;
  placeholder?: string;
  autoFocus?: boolean;
  maxLength?: number;
}

/** Garde le texte tapé pendant la frappe ; en quittant, retire les espaces du début et de la fin. */
function useText(value: string, onChange: (value: string) => unknown) {
  const [text, setText] = useState<string>();
  const [shown, change] = useEcho(value, onChange);
  const settle = () => {
    if (text !== undefined && text.trim() !== text) change(text.trim());
    setText(undefined);
  };
  useLastWord(settle);
  return {
    value: text ?? shown,
    onChange: ({ target }: { target: { value: string } }) => {
      const next = target.value.replace(/\n/g, ' ');
      setText(next);
      change(next);
    },
    onBlur: settle,
    onKeyDown: closeOnEnter,
    enterKeyHint: 'done',
    autoComplete: 'off',
  } as const;
}

export function TextField({ label, value, onChange, placeholder, autoFocus, maxLength = 200 }: TextFieldProps) {
  const text = useText(value, onChange);
  return (
    <FieldRow label={label}>
      {(id) => (
        <input
          id={id}
          className={styles.input}
          placeholder={placeholder}
          maxLength={maxLength}
          data-autofocus={autoFocus || undefined}
          {...text}
        />
      )}
    </FieldRow>
  );
}

/** Le titre d'un écran, modifiable et sur plusieurs lignes. `placeholder` : le nom que l'appli donne toute seule (J8). */
export function TitleField({ label, value, onChange, placeholder, autoFocus, maxLength = 200 }: TextFieldProps) {
  const text = useText(value, onChange);
  return (
    // La copie invisible donne sa hauteur au champ.
    <div className={styles.titleField} data-copy={text.value || placeholder}>
      <textarea
        className={styles.title}
        aria-label={label}
        rows={1}
        placeholder={placeholder}
        maxLength={maxLength}
        data-autofocus={autoFocus || undefined}
        {...text}
      />
    </div>
  );
}

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  /** Un exemple à la place du nom, que VoiceOver lit toujours. */
  hint?: string | undefined;
  /** Clavier ouvert dès l'arrivée de la feuille. */
  autoFocus?: boolean;
}

export function SearchField({ value, onChange, label = 'Chercher un aliment', hint = label, autoFocus }: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={styles.search}>
      <Icon name="search" size="1.2rem" />
      <input
        ref={input}
        type="search"
        aria-label={label}
        placeholder={hint}
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        data-autofocus={autoFocus || undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={closeOnEnter}
      />
      {value && (
        <IconButton
          label="Effacer"
          icon="close"
          onPress={() => {
            onChange('');
            input.current!.focus();
          }}
        />
      )}
    </div>
  );
}

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => unknown;
}

/** Un choix parmi quelques-uns sur une seule rangée : le menu d'iOS. Quand la place manque pour des pastilles (repas). */
export function SelectField<T extends string>({ label, value, options, onChange }: SelectFieldProps<T>) {
  const [shown, change] = useEcho(value, onChange);
  return (
    <FieldRow label={label}>
      {(id) => (
        <select
          id={id}
          className={cx(styles.input, styles.pill)}
          value={shown}
          onChange={({ target }) => change(target.value as T)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldRow>
  );
}

interface WhenProps {
  label: string;
  /** « 2026-12-24 » pour un jour, « 12:30 » pour une heure. */
  value: string;
  onChange: (value: string) => unknown;
}

/** Un jour (J7) : ouvre le calendrier. */
export function DayField({ label, value, onChange }: WhenProps) {
  const today = useNav((state) => state.today);
  const [shown, change] = useEcho(value, onChange);
  const title = dayTitle(shown, today);
  return (
    <FieldRow label={label}>
      {(id) => (
        <button
          id={id}
          type="button"
          className={cx(styles.input, styles.pill)}
          aria-label={`${label}, ${title}`}
          onClick={() => {
            ignoreDoubleTap(); // sous le doigt vient un jour du calendrier
            openSheet({ name: 'calendar', day: shown, pick: change });
          }}
        >
          {title}
        </button>
      )}
    </FieldRow>
  );
}

/** L'heure d'une entrée (J7) : la roue d'iOS. Vidée, elle garde l'heure d'avant. */
export function TimeField({ label, value, onChange }: WhenProps) {
  const [shown, change] = useEcho(value, onChange);
  return (
    <FieldRow label={label}>
      {(id) => (
        <input
          id={id}
          type="time"
          className={cx(styles.input, styles.pill)}
          value={shown}
          onChange={({ target }) => target.value && change(target.value.slice(0, 5))}
        />
      )}
    </FieldRow>
  );
}
