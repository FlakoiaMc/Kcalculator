import type { AiLine } from './ai.ts';
import { covers, nameKey, otherState } from './match.ts';
import { fold } from './search.ts';
import type { EntryLine } from './types.ts';

/** Une différence proposée par une correction (I14). `checked` : cochée d'avance, sauf si elle touche une ligne saisie à la main. */
export interface Change {
  kind: 'kept' | 'changed' | 'added' | 'removed';
  line: EntryLine | null;
  answer: AiLine | null;
  checked: boolean;
}

/** Le numéro envoyé à l'IA. Tiré de la position : retirer une ligne entre-temps ne décale pas les autres. */
export const lineNumber = (line: Pick<EntryLine, 'position'>): number => line.position + 1;

/** L'unité d'une ligne, dans les mots du contrat. */
export function unitOf({ unit_label }: Pick<EntryLine, 'unit_label'>): AiLine['unite'] {
  if (unit_label === 'g' || unit_label === 'ml') return unit_label;
  const label = fold(unit_label);
  if (label.startsWith('cuillere a cafe')) return 'cuillere_a_cafe';
  if (label.startsWith('cuillere')) return 'cuillere_a_soupe';
  return (['tranche', 'verre', 'bol', 'poignee'] as const).find((unit) => label.startsWith(unit)) ?? 'piece';
}

/** L'IA rend souvent « riz blanc » pour « Riz blanc, cuit, sans sel ajouté » : c'est le même aliment. */
export function sameFood(line: Pick<EntryLine, 'name'>, answer: AiLine): boolean {
  if (otherState(answer.etat, line.name)) return false;
  return nameKey(answer.nom) === nameKey(line.name) || covers(answer.nom, { label: line.name, group: null, subgroup: null });
}

function sameWeight(line: EntryLine, { quantite, unite, grammes }: AiLine): boolean {
  const counted = unite === unitOf(line) && Math.abs(quantite - line.quantity) <= 0.01 * line.quantity;
  if (line.basis === 'piece' || unite === 'ml') return counted;
  const weight = line.quantity * line.unit_amount;
  // Le même compte garde le poids de la base : 2 œufs font 100 g, même rendus à 110 (I8).
  return Math.abs(grammes - weight) <= (counted ? 0.15 * weight : Math.max(1, 0.02 * weight));
}

/** Les lignes actuelles dans leur ordre, puis les ajouts. Un ajout qui vise une ligne disparue la ferait revenir : il est décoché. */
export function diffLines(current: readonly EntryLine[], answer: readonly AiLine[]): Change[] {
  const added = new Set(answer);
  const known = new Set([0, ...current.map(lineNumber)]);
  const changes = current.map((line): Change => {
    const match = answer.find((one) => one.ligne === lineNumber(line)) ?? null;
    if (match) added.delete(match);
    const kind = !match ? 'removed' : sameFood(line, match) && sameWeight(line, match) ? 'kept' : 'changed';
    return { kind, line, answer: match, checked: kind === 'kept' || line.origin !== 'user' };
  });
  return [...changes, ...[...added].map((one): Change => ({ kind: 'added', line: null, answer: one, checked: known.has(one.ligne) }))];
}
