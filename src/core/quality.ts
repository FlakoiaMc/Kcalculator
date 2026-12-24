/**
 * Lecture des teneurs Ciqual et contrôles de cohérence d'une fiche (A3, A6, P5).
 * Portage de doc/specs/reference/base/controles.py : mêmes seuils, mêmes textes.
 */
import type { Values } from './types.ts';

/** Valeurs pour 100 g ou 100 ml. Absente ou null : inconnue. */
export interface Measured extends Partial<Values> {
  saturated?: number | null;
  kj?: number | null;
  alcohol?: number | null;
  polyols?: number | null;
  acids?: number | null;
}

/** Une teneur Ciqual. « traces » et « < 0,5 » valent 0 ; une forme imprévue lève une erreur, on ne devine jamais. */
export function readValue(raw: string | null | undefined): { value: number | null; flag: string | null } {
  const text = (raw ?? '').replaceAll('\u00a0', ' ').trim();
  if (text === '' || text === '-') return { value: null, flag: 'absent' };
  if (text.toLowerCase() === 'traces') return { value: 0, flag: 'traces' };
  const [, below, digits] = text.match(/^(<\s*)?(\d+(?:[.,]\d+)?)$/) ?? [];
  if (!digits) throw new Error(`valeur inattendue : '${raw}'`);
  const number = digits.replace(',', '.');
  return below ? { value: 0, flag: `inferieur_a_${number}` } : { value: Number(number), flag: null };
}

/** kcal pour 100, coefficients du règlement UE 1169/2011 (annexe XIV). Les glucides ne comptent pas les fibres. */
export function computedEnergy({ protein, carbs, fat, fiber, alcohol, polyols, acids }: Measured): number | null {
  if (protein == null || carbs == null || fat == null) return null;
  return 4 * protein + 4 * carbs + 9 * fat + 2 * (fiber ?? 0) + 7 * (alcohol ?? 0) + 2.4 * (polyols ?? 0) + 3 * (acids ?? 0);
}

/** Python arrondit un demi au pair le plus proche : même texte pour la même fiche. */
const whole = new Intl.NumberFormat('en', { maximumFractionDigits: 0, useGrouping: false, roundingMode: 'halfEven' });

/** Les anomalies d'une fiche pour 100 g ou 100 ml. Vide : cohérente. */
export function check(values: Measured): string[] {
  const { kcal, protein, carbs, fat, fiber, sugars, saturated, salt, kj } = values;
  const notes: string[] = [];
  const macros = { proteines: protein, glucides: carbs, lipides: fat };
  for (const [name, x] of Object.entries({ kcal, ...macros })) if (x == null) notes.push(`${name} absent`);
  for (const [name, x] of Object.entries({ ...macros, fibres: fiber, sucres: sugars, satures: saturated, sel: salt }))
    if (x != null && (x < 0 || x > 100)) notes.push(`${name} hors de 0..100`);
  if (kcal != null && (kcal < 0 || kcal > 902)) notes.push('kcal hors de 0..902');
  if (protein != null && carbs != null && fat != null && protein + carbs + fat + (fiber ?? 0) + (salt ?? 0) > 105)
    notes.push('somme des macros > 105 g');
  if (sugars != null && carbs != null && sugars > carbs + 0.5) notes.push('sucres > glucides');
  if (saturated != null && fat != null && saturated > fat + 0.5) notes.push('saturés > lipides');
  if (kj && kcal && (kj / kcal < 3.9 || kj / kcal > 4.5)) notes.push('kJ et kcal incompatibles');

  const computed = computedEnergy(values);
  if (computed != null && kcal != null && Math.abs(kcal - computed) > Math.max(20, 0.15 * Math.max(kcal, computed))) {
    const ratio = computed ? kcal / computed : 0;
    notes.push(
      ratio >= 3.8 && ratio <= 4.6
        ? 'kcal semble être en kJ'
        : `kcal ${whole.format(kcal)} contre ${whole.format(computed)} calculées`,
    );
  }
  return notes;
}
