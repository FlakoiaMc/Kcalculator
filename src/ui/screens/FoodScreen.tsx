import { Fragment, useState } from 'react';
import {
  blankFood, correctionProblem, doubtOf, draftOf, foodProblem, inputOf, PER, type FoodDraft,
} from '../../core/foodForm.ts';
import { FAMILIES, FAMILY_LABELS, type Family } from '../../core/family.ts';
import { fmt, fmtGrams } from '../../core/format.ts';
import type { Basis, Nutrient } from '../../core/types.ts';
import type { Db } from '../../db/db.ts';
import { createFood, foodById, setUserUnit, updateFood } from '../../db/foods.ts';
import { correctFood, originalValues, rereadLine, resetFood } from '../../db/products.ts';
import { favoriteAction } from '../add/foodMenu.ts';
import { createAndAdd } from '../add/add.ts';
import addStyles from '../add/Add.module.css';
import { useDraft } from '../drafts.ts';
import { Doubt } from '../entry/Doubt.tsx';
import { writeFoods } from '../foods.ts';
import {
  Badge, Button, Card, IconButton, List, MACROS, NumberField, Panel, Screen, Section, Segments, SelectField, StatCard, StatRow, TextField,
} from '../kit/index.ts';
import { useLive } from '../live.ts';
import { back } from '../nav.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { Glyph } from '../targets/Overview.tsx';
import { kcalOf } from '../../core/shares.ts';
import { toast } from '../toast.ts';
import styles from './FoodScreen.module.css';

const BASES = (['g', 'ml', 'piece'] as const).map((value) => ({ value, label: PER[value] }));
const UNITS: Record<Basis, string> = { g: 'g', ml: 'ml', piece: 'pièces' };
/** Le champ laisse passer une valeur trop haute : foodProblem la dit, au lieu de la ramener en silence à la borne. */
const ANY = { min: 0, max: Infinity, optional: true } as const;
const FIELDS = [{ key: 'kcal', label: 'Calories', unit: 'kcal' }, ...MACROS.map((macro) => ({ ...macro, unit: 'g' }))] as const;

/** Une liste d'iOS ne connaît que des textes : le vide dit « aucune ». */
const FAMILY_CHOICES: readonly { value: Family | ''; label: string }[] = [
  { value: '', label: 'Aucune' },
  ...FAMILIES.map((value) => ({ value, label: FAMILY_LABELS[value] })),
];

/** `original` : les valeurs sans corrections, pour une fiche qui se corrige ; null pour une fiche personnelle. */
async function readCard(db: Db, foodId: number) {
  const found = await foodById(db, foodId);
  if (!found) return null;
  return { ...found, original: found.food.source === 'personal' ? null : await originalValues(db, foodId) };
}

/** La tête de la fiche : son image, les calories, et la part de chaque macro sur son anneau. Sans calories, il ne reste qu'une photo d'emballage. */
function Head({ name, basis, values, image_url }: Pick<FoodDraft, 'name' | 'basis' | 'values'> & { image_url: string | null }) {
  const { kcal } = values;
  if (kcal === null && !image_url) return null;
  return (
    <div className={styles.head} role="group" aria-label={`Valeurs pour ${PER[basis]}`}>
      <Panel className={styles.top!}>
        <span className={styles.picture}>
          <FoodPicture food={{ name, image_url }} size={84} />
        </span>
        <div className={styles.figures}>
          <p className={styles.kcal}>{kcal === null ? '?' : fmt(kcal)}</p>
          <p className={styles.quiet}>kcal pour {PER[basis]}</p>
        </div>
      </Panel>
      {kcal !== null && (
        <StatRow>
          {MACROS.map(({ key, label }) => {
            const part = kcalOf(key, values[key]);
            return (
              <StatCard
                key={key}
                label={label}
                value={fmtGrams(values[key], 1)}
                ratio={part === null || !kcal ? null : Math.min(part / kcal, 1)}
                tone={key}
                icon={key}
              />
            );
          })}
        </StatRow>
      )}
    </div>
  );
}

interface FoodScreenProps {
  foodId?: number;
  /** Le nom cherché, à reprendre. */
  seedName?: string;
  /** Le code d'un produit inconnu, que la fiche garde (P7). */
  barcode?: string;
  /** La ligne d'où l'on vient : elle seule relit la fiche (P6), ou l'attendait (P8). */
  lineId?: number;
}

/** Un aliment créé, modifié (A12) ou corrigé (P6). */
export function FoodScreen({ foodId, seedName = '', barcode, lineId }: FoodScreenProps) {
  const found = useLive(async (db) => (foodId === undefined ? null : readCard(db, foodId)), [foodId]);
  const [typed, setDraft] = useDraft<FoodDraft | null>('draft.food', null);
  const [saving, setSaving] = useState(false);

  const saved = found && draftOf(found.food, found.units);
  const draft = foodId === undefined ? (typed ?? blankFood(seedName)) : found && (typed ?? saved);
  if (!draft) return <Screen title="Aliment">{null}</Screen>;

  const { name, basis, values, unit, family } = draft;
  const original = found?.original;
  const change = (part: Partial<FoodDraft>) => setDraft({ ...draft, ...part });
  const setValue = (key: Nutrient, x: number | null) => change({ values: { ...values, [key]: x } });
  const input = inputOf(draft);
  const ownUnits = found?.units.filter(({ origin }) => origin !== 'user') ?? [];
  const problem = original ? correctionProblem(input, original, ownUnits.map(({ label }) => label)) : foodProblem(input);
  const corrected = FIELDS.some(({ key }) => original && values[key] !== original[key]);
  const { source = 'personal', quality_note = null, image_url = null } = found?.food ?? {};
  const doubt = doubtOf({ source, basis, quality_note, corrections: corrected ? 1 : 0, ...values });

  const star = found && favoriteAction(found.food);

  const act = async (job: () => Promise<unknown>) => {
    setSaving(true);
    try {
      await job();
    } catch {
      setSaving(false); // write() a déjà montré l'erreur ; la saisie reste
    }
  };
  /** La fiche, puis la ligne d'où l'on vient. */
  const writeCard = (job: (tx: Db) => Promise<void>) =>
    writeFoods(async (tx) => {
      await job(tx);
      if (lineId !== undefined) await rereadLine(tx, lineId);
    });

  const save = () =>
    act(async () => {
      if (foodId === undefined) {
        const food = { ...input, barcode };
        if (lineId === undefined) return createAndAdd(food);
        await writeFoods((tx) => createFood(tx, food)); // la ligne attendait ce code : elle se remplit avec les autres
      } else if (original) {
        await writeCard(async (tx) => {
          await correctFood(tx, foodId, values);
          await setUserUnit(tx, foodId, input.unit);
        });
      } else await writeCard((tx) => updateFood(tx, foodId, input));
      back();
    });

  const reset = () =>
    act(async () => {
      const before = saved!.values;
      await writeCard((tx) => resetFood(tx, foodId!));
      back();
      toast("Valeurs d'origine rétablies", () => writeCard((tx) => correctFood(tx, foodId!, before)));
    });

  return (
    <Screen
      title={original ? 'Corriger la fiche' : 'Aliment'}
      action={star && <IconButton label={star.label} icon={star.icon} onPress={star.run} />}
      footer={
        <>
          <p className={addStyles.problem} role="status">
            {problem?.text}
          </p>
          <Button tone="primary" wide disabled={saving || !!problem} onPress={() => void save()}>
            Enregistrer
          </Button>
        </>
      }
    >
      {original ? (
        <div className={styles.about}>
          <p className={styles.name}>{name}</p>
          {found?.food.brand && <p className={styles.quiet}>{found.food.brand}</p>}
          {values.kcal === null && !image_url && <p className={styles.quiet}>Valeurs pour {PER[basis]}</p>}
          <Head {...draft} image_url={image_url} />
        </div>
      ) : (
        <>
          <Head {...draft} image_url={image_url} />
          <div className={styles.identity}>
            <List>
              <TextField label="Nom" value={name} onChange={(name) => change({ name })} autoFocus={!name} />
              <SelectField label="Famille" value={family ?? ''} options={FAMILY_CHOICES} onChange={(family) => change({ family: family || null })} />
            </List>
          </div>
          {barcode && <p className={`${styles.about} ${styles.quiet}`}>Code-barres {barcode}</p>}
          <Section title="Valeurs pour">
            <Segments label="Valeurs pour" value={basis} onChange={(basis) => change({ basis })} options={BASES} />
          </Section>
        </>
      )}
      <List>
        {FIELDS.map(({ key, label, unit }) => (
          <Fragment key={key}>
            <NumberField
              label={label}
              leading={<Glyph of={key} />}
              unit={unit}
              {...ANY}
              // Une correction remplace une valeur, elle ne l'efface pas : vidé, le champ reprend la sienne.
              optional={!original || original[key] === null}
              value={values[key]}
              onChange={(x) => setValue(key, x)}
            />
            {original && values[key] !== original[key] && (
              <li className={styles.origin}>
                D'origine : {original[key] === null ? '?' : fmt(original[key], 2)}
                {'\u00a0'}
                {unit}
              </li>
            )}
          </Fragment>
        ))}
      </List>
      {doubt && (
        <Card>
          <div className={styles.about}>
            <p>
              <Badge icon="warning">valeurs douteuses</Badge>
            </p>
            <Doubt doubt={doubt} onCorrect={(kcal) => setValue('kcal', kcal)} />
          </div>
        </Card>
      )}
      {!!found?.food.corrections && original && (
        <Button tone="card" wide icon="again" disabled={saving} onPress={() => void reset()}>
          Revenir aux valeurs d'origine
        </Button>
      )}
      <Section title="Une mesure, si tu veux">
        <List>
          <TextField
            label="Mesure"
            placeholder="tranche"
            maxLength={40}
            value={unit.label}
            onChange={(label) => change({ unit: { ...unit, label } })}
          />
          <NumberField
            label="Vaut"
            unit={UNITS[basis]}
            {...ANY}
            value={unit.amount}
            onChange={(amount) => change({ unit: { ...unit, amount } })}
          />
        </List>
      </Section>
    </Screen>
  );
}
