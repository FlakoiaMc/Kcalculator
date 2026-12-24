import { ageOn, BODY_LIMITS, type Body } from '../../core/estimate.ts';
import { fmt } from '../../core/format.ts';
import { FieldRow, List, NumberField, Section, Segments } from '../kit/index.ts';
import styles from './Estimate.module.css';

interface BodySectionProps {
  body: Body;
  /** null : jamais pesé. */
  kg: number | null;
  today: string;
  onBody: (body: Body) => void;
  onKg: (kg: number | null) => void;
}

/** Le champ laisse passer une valeur hors bornes : elle compte comme manquante, et ses bornes se disent dessous. */
const ANY = { min: 0, max: Infinity, optional: true } as const;
type Range = { min: number; max: number };
export const inRange = (x: number, { min, max }: Range) => x >= min && x <= max;

const SEXES = [{ value: 'male', label: 'Homme' }, { value: 'female', label: 'Femme' }] as const;
const FORMULAS = [{ value: 'mifflin', label: 'Mifflin-St Jeor' }, { value: 'katch', label: 'Katch-McArdle' }] as const;
const ABOUT = {
  mifflin: "Juste à 10\u00a0% près pour la plupart des adultes. Garde-la si ta masse grasse n'a pas été bien mesurée.",
  katch: 'Part de ta masse maigre. Plus juste si tu es très sec ou très musclé, avec une masse grasse bien mesurée.',
};

/** Sexe, naissance, taille, poids, masse grasse, formule (C10). */
export function BodySection({ body, kg, today, onBody, onKg }: BodySectionProps) {
  const change = (part: Partial<Body>) => onBody({ ...body, ...part });
  return (
    <Section title="Corps">
      <div className={styles.stack}>
        {/* Rien de coché tant que rien n'est choisi. */}
        <Segments label="Sexe" options={SEXES} value={body.sex ?? ('' as 'male')} onChange={(sex) => change({ sex })} />
        <List>
          <FieldRow label="Date de naissance">
            {(id) => (
              <input
                id={id}
                type="date"
                className={styles.date}
                max={today}
                value={body.birth ?? ''}
                onChange={({ target }) => change({ birth: target.value || null })}
              />
            )}
          </FieldRow>
          <Bounds value={body.birth && ageOn(body.birth, today)} limits={BODY_LIMITS.age} unit="ans" />
          <NumberField label="Taille" unit="cm" {...ANY} integer value={body.height} onChange={(height) => change({ height })} />
          <Bounds value={body.height} limits={BODY_LIMITS.height} unit="cm" />
          <NumberField label="Poids" unit="kg" {...ANY} decimals={1} value={kg} onChange={onKg} />
          <Bounds value={kg} limits={BODY_LIMITS.kg} unit="kg" />
          <NumberField
            label="Masse grasse"
            unit="%"
            {...ANY}
            decimals={1}
            value={body.body_fat}
            onChange={(body_fat) => change({ body_fat })}
          />
          <Bounds value={body.body_fat} limits={BODY_LIMITS.body_fat} unit="%" />
        </List>
        <p className={styles.help}>Le poids tapé ici devient ta pesée du jour. La masse grasse est facultative.</p>
        <Segments label="Formule" options={FORMULAS} value={body.formula} onChange={(formula) => change({ formula })} />
        <p className={styles.help}>{ABOUT[body.formula]}</p>
      </div>
    </Section>
  );
}

function Bounds({ value, limits, unit }: { value: number | null | ''; limits: Range; unit: string }) {
  if (typeof value !== 'number' || inRange(value, limits)) return null;
  return (
    <li className={styles.bounds}>
      Entre {fmt(limits.min)} et {fmt(limits.max)}
      {'\u00a0'}
      {unit}.
    </li>
  );
}
