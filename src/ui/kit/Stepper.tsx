import { IconButton } from './Button.tsx';
import { FieldRow, NumberInput, useEcho } from './Field.tsx';
import type { Limits } from './typing.ts';
import styles from './Stepper.module.css';

interface StepperProps extends Limits {
  /** « Portions », « Quantité » : le nom du champ. */
  label: string;
  value: number;
  /** Peut rendre la promesse de write(). */
  onChange: (value: number) => unknown;
  /** La valeur suivante, ou null pour griser le bouton. Vient avec les bornes : `{...counterOf(unit)}`, `{...PORTIONS}`. */
  step: (value: number, direction: 1 | -1) => number | null;
}

/** − champ +, sur toute la largeur. Les touchers rapides s'ajoutent, sans attendre la base. */
export function Stepper({ id, label, value, onChange, step, ...limits }: StepperProps & { id?: string }) {
  const [shown, change] = useEcho(value, onChange);
  const button = (name: string, icon: 'minus' | 'plus', direction: 1 | -1) => {
    const next = step(shown, direction);
    return (
      <IconButton
        label={name}
        icon={icon}
        tone="raised"
        disabled={next === null}
        onPress={() => next !== null && change(next)}
      />
    );
  };
  return (
    <div className={styles.stepper} role="group" aria-label={label}>
      {button('Moins', 'minus', -1)}
      <NumberInput
        id={id}
        label={label}
        className={styles.input}
        value={shown}
        onChange={(next) => next !== null && change(next)}
        decimals={2}
        {...limits}
      />
      {button('Plus', 'plus', 1)}
    </div>
  );
}

/** Le même au bout d'une rangée, son nom écrit devant : « Portions ». */
export function StepperField(props: StepperProps) {
  return (
    <FieldRow label={props.label}>
      {(id) => (
        <div className={styles.compact}>
          <Stepper id={id} {...props} />
        </div>
      )}
    </FieldRow>
  );
}
