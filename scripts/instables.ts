/** Ce qui casse pendant `npm run verif` : pour de bon, ou une fois sur dix. */

/** Ce qui sert ici du rapport JSON de Playwright. */
export interface Report {
  suites?: Suite[];
}
interface Suite {
  title: string;
  file: string;
  suites?: Suite[];
  specs: { title: string; file: string; line: number; tests: { projectName: string; status: string }[] }[];
}

export interface Result {
  /** « [webkit] kit › champs › le texte » : le même d'une vérification à l'autre, même si l'essai change de ligne. */
  name: string;
  project: string;
  /** « kit.spec.ts:20 », pour le rejouer. */
  where: string;
  /** Il a donné ce qu'on attendait de lui. */
  ok: boolean;
}

export function readReport({ suites = [] }: Report): Result[] {
  const read = (suite: Suite, groups: readonly string[]): Result[] => [
    ...suite.specs.flatMap(({ title, file, line, tests }) =>
      tests
        .filter(({ status }) => status !== 'skipped')
        .map(({ projectName, status }) => ({
          name: `[${projectName}] ${[...groups, title].join(' › ')}`,
          project: projectName,
          where: `${file}:${line}`,
          ok: status === 'expected',
        })),
    ),
    ...(suite.suites ?? []).flatMap((group) => read(group, [...groups, group.title])),
  ];
  return suites.flatMap((suite) => read(suite, [suite.title.replace('.spec.ts', '')]));
}

/** `replay` : les mêmes, rejoués plusieurs fois au calme. Jamais vert, un essai est cassé ; sinon, il est instable. */
export function sortFailures(failed: readonly Result[], replay: readonly Result[]) {
  const counted = failed.map((test) => {
    const again = replay.filter(({ name }) => name === test.name);
    return { ...test, passed: again.filter(({ ok }) => ok).length, of: again.length };
  });
  return { broken: counted.filter(({ passed }) => !passed), unstable: counted.filter(({ passed }) => passed) };
}

/** Pour chaque essai, les jours où une vérification l'a trouvé instable. */
export type Memory = Record<string, string[]>;

export const remember = (memory: Memory, names: readonly string[], day: string): Memory => ({
  ...memory,
  ...Object.fromEntries(names.map((name) => [name, [...(memory[name] ?? []), day]])),
});
