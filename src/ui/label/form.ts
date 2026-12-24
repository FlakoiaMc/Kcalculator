import type { AiLabel } from '../../core/ai.ts';
import { doubtOf, type Doubt } from '../../core/foodForm.ts';
import { check } from '../../core/quality.ts';
import type { Basis, FoodSource, Nutrient, Values } from '../../core/types.ts';

/** Le produit que son code désigne déjà : il se corrige, il ne se double pas (I15). */
export interface Known {
  id: number;
  source: FoodSource;
  brand: string | null;
  basis: Basis;
  /** Ses valeurs avant l'étiquette. */
  values: Values;
}

/** Ce que l'écran montre pour accord. */
export interface LabelForm {
  known: Known | null;
  name: string;
  basis: Basis;
  values: Values;
  /** Les kilojoules de l'étiquette, pour le contrôle ; null une fois les calories corrigées. */
  kj: number | null;
}

const KJ_PER_KCAL = 4.184;
const EMPTY: Values = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };

export const blankForm = (): LabelForm => ({ known: null, name: '', basis: 'g', values: EMPTY, kj: null });

/** Le nom, et la marque s'il ne la dit pas : une fiche personnelle n'a pas de champ pour elle. */
function nameOf({ nom, marque }: AiLabel): string {
  const [name, brand] = [nom.trim(), marque.trim()];
  return name.toLowerCase().includes(brand.toLowerCase()) ? name : `${name} ${brand}`.trim();
}

/** L'étiquette lue, posée sur ce qu'on savait : une valeur qu'elle ne donne pas reste celle de la fiche. */
export function fillForm(form: LabelForm, label: AiLabel): LabelForm {
  const { kj } = label;
  const read: Record<Nutrient, number | null> = {
    kcal: label.kcal ?? (kj === null ? null : Math.round(kj / KJ_PER_KCAL)),
    protein: label.proteines,
    carbs: label.glucides,
    fat: label.lipides,
    fiber: label.fibres,
    sugars: label.sucres,
    salt: label.sel,
  };
  const values = { ...form.values };
  for (const [key, value] of Object.entries(read)) if (value !== null) values[key as Nutrient] = value;
  // La base d'un produit d'Open Food Facts ne se corrige pas (P6).
  const basis = form.known?.source === 'off' ? form.basis : label.base === '100ml' ? 'ml' : 'g';
  return { ...form, name: form.known ? form.name : nameOf(label), basis, values, kj };
}

/** Le contrôle d'un produit lu (P5), kilojoules compris. */
export const labelDoubt = ({ basis, values, kj }: LabelForm): Doubt | null =>
  doubtOf({ source: 'off', basis, corrections: 0, quality_note: check({ ...values, kj }).join(', ') || null, ...values });
