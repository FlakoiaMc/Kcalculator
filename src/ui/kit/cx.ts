/** Réunit des noms de classes, sans ceux qui manquent. */
export const cx = (...names: (string | false | undefined)[]): string => names.filter(Boolean).join(' ');
