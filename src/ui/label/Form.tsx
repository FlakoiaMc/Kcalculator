import { foodProblem, PER } from '../../core/foodForm.ts';
import { fmt } from '../../core/format.ts';
import type { Basis, Nutrient } from '../../core/types.ts';
import { Doubt } from '../entry/Doubt.tsx';
import { Badge, Card, Icon, List, MACROS, NumberField, Panel, Section, Segments, TextField } from '../kit/index.ts';
import { inputOfForm } from './add.ts';
import { labelDoubt, type LabelForm } from './form.ts';
import styles from './Label.module.css';

const BASES = (['g', 'ml'] as const).map((value) => ({ value, label: PER[value] }));
/** Le champ laisse passer une valeur trop haute : foodProblem la dit. */
const ANY = { min: 0, max: Infinity } as const;
const REST = [
  { key: 'fiber', label: 'Fibres' },
  { key: 'sugars', label: 'Sucres' },
  { key: 'salt', label: 'Sel' },
] as const;

export const formProblem = (form: LabelForm) => foodProblem(inputOfForm(form))?.text;

/** L'étiquette lue, à relire et corriger avant de l'accepter (I15) ; vide, à recopier à la main. */
export function Form({ form, note, onChange }: { form: LabelForm; note: string; onChange: (form: LabelForm) => void }) {
  const { known, name, basis, values } = form;
  const change = (part: Partial<LabelForm>) => onChange({ ...form, ...part });
  const setValue = (key: Nutrient, x: number | null) => change({ values: { ...values, [key]: x } });
  const doubt = Object.values(values).some((value) => value !== null) && labelDoubt(form);
  const online = known?.source === 'off';
  // Une correction remplace une valeur, elle ne l'efface pas : vidé, le champ reprend la sienne (P6).
  const optional = (key: Nutrient) => !online || known.values[key] === null;
  const bases = basis === 'piece' ? [...BASES, { value: 'piece' as Basis, label: PER.piece }] : BASES;
  return (
    <>
      {note && (
        <p className={`${styles.about} ${styles.quiet}`} role="status">
          {note}
        </p>
      )}
      {values.kcal !== null && (
        <Panel className={styles.key}>
          <p className={styles.number}>{fmt(values.kcal)}</p>
          <p className={styles.quiet}>kcal pour {PER[basis]}</p>
        </Panel>
      )}
      {/* Avant les champs : dessous, on ne verrait que le bouton grisé. */}
      {doubt && (
        <Card>
          <div className={styles.about}>
            <p>
              <Badge icon="warning">valeurs douteuses</Badge>
            </p>
            {/* Les kilojoules lus ne valent plus : c'est avec eux que les calories étaient confondues. */}
            <Doubt doubt={doubt} onCorrect={(kcal) => change({ values: { ...values, kcal }, kj: null })} />
          </div>
        </Card>
      )}
      {online ? (
        <div className={styles.about}>
          <p className={styles.name}>{name}</p>
          {known.brand && <p>{known.brand}</p>}
          <p className={styles.quiet}>Valeurs pour {PER[basis]}</p>
        </div>
      ) : (
        <>
          <List>
            <TextField label="Nom" value={name} onChange={(name) => change({ name })} />
          </List>
          <Section title="Valeurs pour">
            <Segments<Basis> label="Valeurs pour" value={basis} onChange={(basis) => change({ basis })} options={bases} />
          </Section>
        </>
      )}
      <List>
        <NumberField
          label="Calories"
          leading={<Sign of="kcal" />}
          unit="kcal"
          {...ANY}
          optional={optional('kcal')}
          value={values.kcal}
          onChange={(x) => setValue('kcal', x)}
        />
        {MACROS.map(({ key, label }) => (
          <NumberField
            key={key}
            label={label}
            leading={<Sign of={key} />}
            unit="g"
            {...ANY}
            optional={optional(key)}
            value={values[key]}
            onChange={(x) => setValue(key, x)}
          />
        ))}
        {REST.map(({ key, label }) => (
          <NumberField
            key={key}
            label={label}
            leading={<Sign of={key} />}
            unit="g"
            {...ANY}
            optional={optional(key)}
            value={values[key]}
            onChange={(x) => setValue(key, x)}
          />
        ))}
      </List>
    </>
  );
}

/** Le pictogramme du nutriment, à sa couleur ; son nom est écrit à côté. */
function Sign({ of }: { of: Nutrient }) {
  return (
    <span className={`${styles.icon} ${styles[of]}`} data-decor>
      <Icon name={of === 'kcal' ? 'flame' : of} size={20} />
    </span>
  );
}
