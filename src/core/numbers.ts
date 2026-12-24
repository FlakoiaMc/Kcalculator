/**
 * Plus grand entier ≤ x + 0,5 (partie 7).
 * Le milliardième rend son demi à un total que les additions ont laissé à 146,49999999999997.
 */
export function round(x: number): number {
  return Math.floor(x + 0.5 + 1e-9);
}

/** Le même arrondi, à `decimals` chiffres après la virgule. */
export function roundTo(x: number, decimals: number): number {
  return round(x * 10 ** decimals) / 10 ** decimals;
}

/** Un nombre tapé au clavier, ou null s'il n'y en a pas : une saisie vide n'est jamais zéro (règle 3). */
export function parseDecimal(text: string): number | null {
  const compact = text.replace(/\s/g, '').replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(compact) ? Number(compact) : null;
}
