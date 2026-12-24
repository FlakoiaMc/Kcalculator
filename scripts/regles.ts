/**
 * Les règles du PRD qu'aucun essai ne cite : `npm run regles` (toutes les étapes) ou `npm run regles -- 1 2`.
 * Le contenu de chaque étape vient de la partie 17 (« Contenu : J1 à J19, A1 à A13 »). Le nom d'un essai commence par sa règle.
 */
import { globSync, readFileSync } from 'node:fs';

const prd = readFileSync('doc/specs/PRD.md', 'utf8');
const texts = new Map([...prd.matchAll(/^- \*\*([A-Z]\d+)\*\* (.*)$/gm)].map(([, rule, text]) => [rule!, text!]));

/** « J1 à J19, D12 » : J1, J2… J19, D12. */
const expand = (list: string) =>
  [...list.matchAll(/([A-Z])(\d+)(?: à \1(\d+))?/g)].flatMap(([, letter, from, to = from]) =>
    Array.from({ length: Number(to) - Number(from) + 1 }, (_, i) => `${letter}${Number(from) + i}`),
  );
const steps = [...prd.matchAll(/^### Étape (\d) [^]*?\*\*Contenu\*\* : (.*)$/gm)].map(([, step, list]) => ({ step: step!, rules: expand(list!) }));

const cited = new Map<string, number>();
for (const file of globSync(['src/**/*.test.ts', 'scripts/**/*.test.ts', 'e2e/**/*.spec.ts']))
  for (const [, title] of readFileSync(file, 'utf8').matchAll(/\b(?:test|describe)\(\s*[`'"](.*?)[`'"],/g))
    for (const [rule] of title!.matchAll(/\b[A-Z]\d+\b/g)) cited.set(rule, (cited.get(rule) ?? 0) + 1);

const asked = process.argv.slice(2);
for (const { step, rules } of steps.filter(({ step }) => !asked.length || asked.includes(step))) {
  const missing = rules.filter((rule) => !cited.has(rule));
  console.log(`Étape ${step} : ${rules.length - missing.length} règles citées sur ${rules.length}`);
  for (const rule of missing) console.log(`  ${rule} ${texts.get(rule)?.slice(0, 130) ?? '(absente du PRD)'}`);
}
