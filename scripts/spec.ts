/** Ce que le PRD demande, et ce que les essais en citent. */

/** La spec est le PRD de plus haut numéro. */
export const latest = (paths: readonly string[]): string => {
  const version = (path: string) => Number(/v(\d+)\.md$/.exec(path)?.[1]);
  return [...paths].sort((a, b) => version(b) - version(a))[0]!;
};

/** « J1 à J19, D12 » : J1, J2… J19, D12. */
const expand = (list: string) =>
  [...list.matchAll(/([A-Z])(\d+)(?: à \1(\d+))?/g)].flatMap(([, letter, from, to = from]) =>
    Array.from({ length: Number(to) - Number(from) + 1 }, (_, i) => `${letter}${Number(from) + i}`),
  );

/** Le contenu de chaque étape vient de la partie 17 (« Contenu : J1 à J19, A1 à A13 »). Le nom d'un essai commence par sa règle. */
export function check(prd: string, titles: readonly string[]) {
  const texts = new Map([...prd.matchAll(/^- \*\*([A-Z]\d+)\*\* (.*)$/gm)].map(([, rule, text]) => [rule!, text!]));
  const cited = new Set(titles.flatMap((title) => title.match(/\b[A-Z]\d+\b/g) ?? []));
  const planned = new Set<string>();
  const steps = [...prd.matchAll(/^### Étape (\d+) [^]*?\*\*Contenu\*\* : (.*)$/gm)].map(([, step, list]) => {
    const rules = expand(list!);
    // Une règle réécrite plus tard appartient à sa première étape : ses vieux essais ne commencent pas la nouvelle.
    const started = rules.some((rule) => cited.has(rule) && !planned.has(rule));
    for (const rule of rules) planned.add(rule);
    return { step: step!, rules, missing: rules.filter((rule) => !cited.has(rule)), started };
  });
  return {
    texts,
    steps,
    /** Sans essai, dans une étape commencée. Une étape dont aucune règle neuve n'est citée est à venir. */
    late: steps.filter(({ started }) => started).flatMap(({ missing }) => missing),
    unknown: [...cited].filter((rule) => !texts.has(rule)),
    loose: [...texts.keys()].filter((rule) => !planned.has(rule)),
  };
}
