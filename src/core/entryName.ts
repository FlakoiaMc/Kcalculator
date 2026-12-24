/** « Riz blanc, cuit » donne « Riz blanc » : coupé à la première virgule, sans parenthèse restée ouverte. */
function shorten(name: string): string {
  // Une virgule suivie d'un chiffre est décimale : « Lait 1,5 % ».
  const start = name.split(/,(?!\d)/).map((part) => part.trim()).find(Boolean) ?? '';
  return start.replace(/\s*\([^)]*$/, '') || start;
}

/** Au milieu d'une phrase, un nom perd sa majuscule ; un sigle (« BN ») la garde. */
function uncapitalize(name: string): string {
  return /^\P{L}*\p{Lu}\P{L}*\p{Lu}/u.test(name) ? name : name.slice(0, 1).toLowerCase() + name.slice(1);
}

/** Le nom d'une entrée (J8) : celui qu'on lui a donné, sinon ses trois premières lignes. */
export function entryName(name: string, lineNames: readonly string[]): string {
  const [first, ...others] = lineNames.map(shorten).filter(Boolean).slice(0, 3);
  return name.trim() || [first, ...others.map(uncapitalize)].join(', ') || 'Repas en attente';
}
