import type { AiLine } from '../../core/ai.ts';
import { sameFood, type Change } from '../../core/diff.ts';
import { toQuantity } from '../../core/match.ts';
import { fmtQuantity } from '../../core/measure.ts';
import type { EntryLine, FoodUnit } from '../../core/types.ts';

const LABELS: Record<Change['kind'], string> = { kept: 'Gardée', changed: 'Changée', added: 'Ajoutée', removed: 'Retirée' };

const UNITS: Record<AiLine['unite'], string> = {
  g: 'g',
  ml: 'ml',
  piece: 'pièce',
  tranche: 'tranche',
  cuillere_a_soupe: 'cuillère à soupe',
  cuillere_a_cafe: 'cuillère à café',
  verre: 'verre',
  bol: 'bol',
  poignee: 'poignée',
};

const lineText = (line: EntryLine) => `${line.name}, ${fmtQuantity(line, line.basis)}`;

function afterText({ nom, marque, quantite, unite, grammes }: AiLine): string {
  const counted = quantite > 0 && unite !== 'g';
  const quantity = counted
    ? { quantity: quantite, unit_label: UNITS[unite], unit_amount: grammes / quantite }
    : { quantity: grammes, unit_label: 'g', unit_amount: 1 };
  const name = nom.slice(0, 1).toUpperCase() + nom.slice(1);
  return [name, marque, fmtQuantity(quantity, 'g')].filter(Boolean).join(', ');
}

/**
 * Une différence, avant et après en clair (I14). Une ligne gardée n'a pas d'après : rien n'y change.
 * `units` : les mesures de la fiche de la ligne. Le même aliment montre ce qui sera noté, pas les mots de l'IA.
 */
export function describe(
  { kind, line, answer }: Change,
  units: readonly FoodUnit[] = [],
): { label: string; before: string | null; after: string | null } {
  const after = (next: AiLine) =>
    line && sameFood(line, next)
      ? lineText({ ...line, ...toQuantity(next, line.basis, units).quantity })
      : afterText(next);
  return {
    label: LABELS[kind],
    before: line && lineText(line),
    after: answer && kind !== 'kept' ? after(answer) : null,
  };
}
