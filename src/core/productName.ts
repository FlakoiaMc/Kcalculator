/** « MOUSSAKA AU BŒUF », sur un emballage, crie dans le journal : tout en capitales, un nom se lit en minuscules. Un sigle court reste. */
export function calm(name: string): string {
  const letters = name.match(/\p{L}/gu) ?? [];
  if (letters.length < 5 || letters.some((letter) => letter !== letter.toUpperCase())) return name;
  return name.toLowerCase().replace(/\p{L}/u, (letter) => letter.toUpperCase());
}
