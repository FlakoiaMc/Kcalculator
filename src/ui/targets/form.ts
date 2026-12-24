import { fmt, fmtGrams, fmtKcal } from '../../core/format.ts';
import { excess, link, TARGET_LIMITS } from '../../core/targets.ts';
import type { Target } from '../../core/types.ts';

/** Les quatre champs. null : pas encore rempli. */
export type TargetForm = { [K in keyof Target]: number | null };

export const EMPTY: TargetForm = { kcal: null, protein: null, carbs: null, fat: null };

export const isComplete = (form: TargetForm): form is Target => Object.values(form).every((x) => x !== null);

/** Change un champ. Dès qu'il y a de quoi, celui qui dépend des autres suit (C1). */
export function edit(form: TargetForm, field: keyof Target, value: number | null): TargetForm {
  if (value !== null && isComplete(form)) return link(form, field, value);
  const next = { ...form, [field]: value };
  const { kcal, protein, carbs, fat } = next;
  if (protein === null || fat === null) return next;
  // -1 : une valeur que rien n'égale, pour que link() voie un changement et calcule.
  if (kcal !== null) return link({ kcal: -1, protein, carbs: 0, fat }, 'kcal', kcal);
  if (carbs !== null) return link({ kcal: 0, protein, carbs: -1, fat }, 'carbs', carbs);
  return next;
}

/** Ce qui empêche d'enregistrer une cible complète, en une phrase (C2, C3). */
export function problem(form: TargetForm): string | null {
  if (!isComplete(form)) return null;
  const over = excess(form);
  if (over) {
    const ways = [
      over.protein <= form.protein && `${fmtGrams(over.protein)} de protéines`,
      over.fat <= form.fat && `${fmtGrams(over.fat)} de lipides`,
    ].filter((way) => way !== false);
    return `${fmtKcal(over.kcal)} de trop : retire ${ways.join(' ou ') || 'des protéines et des lipides'}.`;
  }
  // Un nombre tapé reste dans ses bornes ; seuls les deux qui se calculent peuvent en sortir.
  const { kcal, carbs } = TARGET_LIMITS;
  if (form.kcal < kcal.min || form.kcal > kcal.max)
    return `${fmtKcal(form.kcal)} : il en faut entre ${fmt(kcal.min)} et ${fmt(kcal.max)}.`;
  if (form.carbs > carbs.max) return `${fmtGrams(form.carbs)} de glucides : ${fmtGrams(carbs.max)} au plus.`;
  return null;
}
