/**
 * La spec et les essais disent-ils la même chose ? `npm run regles`, ou `npm run regles -- 1 2` pour ne lire que ces étapes.
 * Échoue si une étape commencée a une règle sans essai, si un essai cite une règle que le PRD n'a pas, ou si une règle n'est dans aucune étape.
 */
import { globSync, readFileSync } from 'node:fs';
import { check, latest } from './spec.ts';

const titles = globSync(['src/**/*.test.ts', 'scripts/**/*.test.ts', 'e2e/**/*.spec.ts']).flatMap((file) =>
  [...readFileSync(file, 'utf8').matchAll(/\b(?:test|describe)\(\s*[`'"](.*?)[`'"],/g)].map(([, title]) => title!),
);
const { texts, steps, late, unknown, loose } = check(readFileSync(latest(globSync('doc/specs/PRD v*.md')), 'utf8'), titles);

const asked = process.argv.slice(2);
for (const { step, rules, missing } of steps.filter(({ step }) => !asked.length || asked.includes(step))) {
  console.log(`Étape ${step} : ${rules.length - missing.length} règles citées sur ${rules.length}`);
  for (const rule of missing) console.log(`  ${rule} ${texts.get(rule)?.slice(0, 130) ?? '(absente du PRD)'}`);
}
if (unknown.length) console.log(`Citées par un essai, absentes du PRD : ${unknown.join(', ')}`);
if (loose.length) console.log(`Dans le PRD, mais dans aucune étape : ${loose.join(', ')}`);
if (late.length || unknown.length || loose.length) process.exitCode = 1;
