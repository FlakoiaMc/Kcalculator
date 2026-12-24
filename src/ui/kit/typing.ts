import { parseDecimal, round } from '../../core/numbers.ts';

/** Ce qu'un champ nombre accepte. `optional` : vidé, il devient inconnu (null). */
export interface Limits {
  min: number;
  max: number;
  integer?: boolean | undefined;
  optional?: boolean | undefined;
}

function read(text: string, { integer }: Limits): number | null {
  const x = parseDecimal(text);
  return x !== null && integer ? round(x) : x;
}

/** Pendant la frappe : ce qu'il faut écrire, ou undefined tant que le texte ne vaut rien (« 18 », au début de 1 800). */
export function typed(text: string, limits: Limits): number | null | undefined {
  if (!text.trim()) return limits.optional ? null : undefined;
  const x = read(text, limits);
  return x !== null && x >= limits.min && x <= limits.max ? x : undefined;
}

/** En quittant le champ : une valeur entre les bornes. Vide, illisible ou zéro : celle d'avant la frappe. */
export function settled(text: string, before: number | null, limits: Limits): number | null {
  if (!text.trim() && limits.optional) return null;
  const x = read(text, limits);
  if (x === null || (x === 0 && limits.min > 0)) return before;
  return Math.min(Math.max(x, limits.min), limits.max);
}

/**
 * Un champ affiche ce qu'il vient d'envoyer sans attendre la base. Il en reçoit l'écho plus tard, valeur par valeur.
 * Rend les valeurs envoyées qui n'ont pas encore leur écho ; vide : la valeur reçue fait foi.
 */
export function echoesLeft<T>(sent: readonly T[], received: T): T[] {
  const index = sent.indexOf(received);
  return index < 0 ? [] : sent.slice(index + 1);
}
