import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { keepSteps, keptSteps, stepsOf } from './steps.ts';

/** Le Cache du navigateur, réduit à ce que les étapes en lisent. */
let files = new Map<string, Response>();
beforeEach(() => {
  files = new Map();
  const cache = { match: async (key: string) => files.get(key)?.clone(), put: async (key: string, file: Response) => void files.set(key, file) };
  Object.assign(globalThis, { caches: { open: async () => cache } });
});

test('R14 une étape par ligne, sans les numéros ni les cases que le site écrit parfois', () => {
  assert.deepEqual(stepsOf('Wash it.\r\nCook it.\r\n\r\nServe.'), ['Wash it.', 'Cook it.', 'Serve.']);
  assert.deepEqual(stepsOf('STEP 1\r\nWash it.\r\nSTEP 2\r\nCook it.'), ['Wash it.', 'Cook it.']);
  assert.deepEqual(stepsOf('1. Wash it.\n2) Cook it.\nStep 3: Serve.'), ['Wash it.', 'Cook it.', 'Serve.']);
  assert.deepEqual(stepsOf('1\r\nWash it.\r\n2\r\nCook it.\r\n\u200b'), ['Wash it.', 'Cook it.']);
  assert.deepEqual(stepsOf('▢ Wash it.\n• Cook it.\n- Serve.'), ['Wash it.', 'Cook it.', 'Serve.']);
});

test('R14 un nombre qui compte reste : quantité, durée, température', () => {
  const steps = ['1.5 litres of water go in.', '10-15 minutes later, stir.', '2 eggs follow.'];
  assert.deepEqual(stepsOf(steps.join('\n')), steps);
});

test('R14 un seul bloc se coupe à ses phrases ; rien à lire : aucune étape', () => {
  assert.deepEqual(stepsOf('Heat to 180. Cook for approx. 5 minutes! Serve warm.'), ['Heat to 180.', 'Cook for approx. 5 minutes!', 'Serve warm.']);
  assert.deepEqual(stepsOf(' \r\n '), []);
});

test('R14 D16 la traduction se range à côté de la recette, et se relit', async () => {
  assert.equal(await keptSteps('53006', 'Wash it.'), null);
  await keepSteps('53006', 'Wash it.', ['Laver.']);
  assert.deepEqual(await keptSteps('53006', 'Wash it.'), ['Laver.']);
  assert.equal(await keptSteps('53007', 'Wash it.'), null);
});

test('R14 le site a changé le texte depuis, ou le rangement est abîmé : à traduire de nouveau', async () => {
  await keepSteps('53006', 'Wash it.', ['Laver.']);
  assert.equal(await keptSteps('53006', 'Wash it twice.'), null);
  for (const key of files.keys()) files.set(key, new Response('coupé'));
  assert.equal(await keptSteps('53006', 'Wash it.'), null);
});

test('R14 sans Cache, rien ne se range et rien ne casse', async () => {
  Reflect.deleteProperty(globalThis, 'caches');
  await keepSteps('53006', 'Wash it.', ['Laver.']);
  assert.equal(await keptSteps('53006', 'Wash it.'), null);
});
