/** Codes-barres (P2). */

/** 8 ou 13 chiffres, zéros de tête remis en ordre ; null si ce n'est pas un code. */
export function normalizeBarcode(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, '');
  if (!/^\d{8,}$/.test(digits)) return null;
  const code = digits.replace(/^0+/, '');
  if (code === '' || code.length > 13) return null;
  return code.padStart(code.length > 8 ? 13 : 8, '0');
}

/** Code propre au magasin : treize chiffres commençant par 2. Open Food Facts ne le connaît pas. */
export function isStoreCode(code: string): boolean {
  return /^2\d{12}$/.test(code);
}

/** La clé de contrôle est juste : un code tapé de travers se voit avant l'appel. */
export function hasValidKey(code: string): boolean {
  // Depuis la droite, clé comprise, les chiffres pèsent 1, 3, 1, 3… et la somme finit par 0.
  const sum = [...code].reverse().reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
  return /^\d+$/.test(code) && sum % 10 === 0;
}
