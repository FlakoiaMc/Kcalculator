/** Le chantier ne sert que quelques fois par an : cet essai le joue avec de faux agents, pour qu'il marche ce jour-là. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

type Call = { prompt: string; label: string; phase: string };
const AsyncFunction = (async () => {}).constructor as new (...args: string[]) => (...values: unknown[]) => Promise<unknown>;

/** Le script tel que l'outil Workflow le lance ; chaque agent rend ce que `answer` décide. */
async function play(args: unknown, answer: (call: Call) => unknown = () => ({ demandes: [], defauts: [] })) {
  const source = readFileSync('.claude/workflows/chantier.js', 'utf8').replace('export const meta', 'const meta');
  const calls: Call[] = [];
  const agent = async (prompt: string, { label, phase }: Omit<Call, 'prompt'>) => {
    calls.push({ prompt, label, phase });
    return answer({ prompt, label, phase });
  };
  const parallel = (jobs: (() => Promise<unknown>)[]) => Promise.all(jobs.map((job) => job().catch(() => null)));
  const quiet = () => {};
  const result = await new AsyncFunction('args', 'agent', 'parallel', 'phase', 'log', source)(args, agent, parallel, quiet, quiet);
  return { calls, result };
}

const lots = [
  { nom: 'accueil', fichiers: ['src/ui/home/'], mission: 'La carte.' },
  { nom: 'calculs', fichiers: ['src/core/budget.ts'], mission: 'Le report.' },
];
const chantier = { but: 'Un essai', lots, raccord: 'Brancher le report.', testeurs: [{ nom: 'suivi', mission: 'Partie 13.' }] };

test('un auteur par lot, puis l’assembleur, puis les testeurs ; à chacun son port', async () => {
  const { calls } = await play(chantier);
  assert.deepEqual(calls.map(({ label }) => label), ['accueil', 'calculs', 'assembleur', 'testeur suivi']);
  const ports = calls.map(({ prompt }) => /npm run essai -- (\d{4})/.exec(prompt)?.[1]);
  assert.equal(new Set(ports).size, 4, `ports : ${ports}`);
});

test('deux chantiers en même temps : chacun ses ports et son rythme', async () => {
  const { calls } = await play({ ...chantier, port: 4310, minutes: 40 });
  assert.match(calls[0]!.prompt, /npm run essai -- 4310/);
  assert.match(calls[0]!.prompt, /40 minutes environ/);
  assert.match((await play(chantier)).calls[0]!.prompt, /20 minutes environ/);
});

test('sans raccord ni testeur, le chantier s’arrête aux auteurs : c’est ainsi qu’on corrige des défauts', async () => {
  const { calls } = await play({ but: 'Corriger', lots });
  assert.equal(calls.length, 2);
});

test('deux lots qui écrivent au même endroit : refusé avant de lancer un seul agent', async () => {
  const clash = [...lots, { nom: 'carte', fichiers: ['src/ui/home/Card.tsx'], mission: 'Une autre carte.' }];
  await assert.rejects(play({ but: 'Un essai', lots: clash }), /accueil et carte .*src\/ui\/home/);
});

test('moins de dix agents dans un chantier', async () => {
  const many = Array.from({ length: 8 }, (_, i) => ({ nom: `lot${i}`, fichiers: [`src/core/${i}.ts`], mission: 'x' }));
  await assert.rejects(play({ ...chantier, lots: many }), /10 agents/);
});

test('ce qu’un auteur demande ailleurs arrive à l’assembleur', async () => {
  const { calls } = await play(chantier, ({ label }) => ({ demandes: label === 'accueil' ? ['Exporter Ring'] : [], defauts: [] }));
  assert.match(calls.find(({ label }) => label === 'assembleur')!.prompt, /Exporter Ring/);
});

test('un auteur sans rendu arrête le chantier avant l’assemblage, et se nomme', async () => {
  const { calls, result } = await play(chantier, ({ label }) => (label === 'calculs' ? null : { demandes: [] }));
  assert.equal(calls.length, 2);
  assert.deepEqual((result as { sansRendu: string[] }).sansRendu, ['calculs']);
});
