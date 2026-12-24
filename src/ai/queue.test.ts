import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { AiAnalysis, AiLine } from '../core/ai.ts';
import { analysisOf, cancelAnalysis, claimAnalysis, receiveAnswer, requestAnalysis, requestCorrection } from '../db/analysis.ts';
import type { Db } from '../db/db.ts';
import { createFood } from '../db/foods.ts';
import { entryView, removeEntry, restore, type Snapshot } from '../db/journal.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { prepare } from '../core/search.ts';
import { foodItems } from '../db/foods.ts';
import { connect } from '../ui/live.ts';
import { AiError, type AiReason, type AiUsage } from './client.ts';
import { workQueue, type Tools } from './queue.ts';

const line = (nom: string, rest: Partial<AiLine> = {}): AiLine => ({
  ...{ ligne: 0, nom, grammes: 100, quantite: 100, unite: 'g', termes: [], alternatives: [], marque: '', etat: 'inconnu', origine: 'vue' },
  ...rest,
});
const answer = (...lignes: AiLine[]): AiAnalysis => ({ statut: 'ok', message: '', nom_entree: 'Repas', lignes });

let db: Db;
let calls: { usage: AiUsage; text: string | undefined; photo: Blob | undefined }[];
let reply: (usage: AiUsage, index: number) => unknown;
let now: string;
let tools: Tools;
beforeEach(async () => {
  db = openNode();
  await openSchema(db);
  for (const name of ['Riz blanc, cuit', 'Beurre doux', 'Beurre demi-sel', 'Tarte au citron', 'Tarte aux pommes'])
    await createFood(db, { ...{ name, basis: 'g', unit: null, kcal: 100, protein: 1, carbs: 1, fat: 1 }, ...{ fiber: null, sugars: null, salt: null } });
  connect(db);
  calls = [];
  now = '2026-12-24T12:00:00.000Z';
  tools = {
    ask: async (usage, { text, photo }) => {
      calls.push({ usage, text, photo });
      const json = reply(usage, calls.length - 1);
      if (json instanceof Error) throw json;
      return { json: await json, model: 'essai' };
    },
    loadPhoto: async (name) => (name === 'a.jpg' ? new Blob(['photo']) : undefined),
    foods: async () => (await foodItems(db)).map((item) => prepare(item)),
    now: () => now,
  };
});
const request = (text: string, photo?: string) =>
  requestAnalysis(db, { ...{ day: '2026-12-24', time: '12:30', name: photo ? '' : text, text }, ...(photo && { photo }) });
const lines = async (entry: number) => (await entryView(db, entry))!.lines.map(({ name }) => name);
const state = async (entry: number) => {
  const { state, attempts, error } = (await analysisOf(db, entry))!;
  return [state, attempts, error];
};
const failure = (reason: AiReason, retryIn?: number) => new AiError(reason, `raison ${reason}`, retryIn);

test('I12 une phrase puis une photo, l’une après l’autre ; une analyse réussie ne se relance pas (I13)', async () => {
  const [text, photo] = [await request('du riz'), await request('sans sauce', 'a.jpg')];
  let together = 0;
  reply = async () => {
    assert.equal(++together, 1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    together--;
    return answer(line('riz blanc'));
  };
  await Promise.all([workQueue(tools), workQueue(tools)]);
  await workQueue(tools);
  assert.deepEqual(calls.map(({ usage, text }) => [usage, text]), [['text', 'du riz'], ['photo', 'sans sauce']]);
  assert.ok(calls[1]!.photo);
  assert.deepEqual([await lines(text), await lines(photo)], [['Riz blanc, cuit'], ['Riz blanc, cuit']]);
});

test('I7 les lignes incertaines partent en un seul appel, sans calories ; un numéro hors liste vaut 0', async () => {
  const entry = await request('repas');
  const pair = line('tarte', { etat: 'cuit', marque: 'Maison' });
  reply = (usage) => (usage === 'choice' ? { choix: [{ ligne: 2, candidat: 2 }, { ligne: 3, candidat: 99 }] } : answer(line('riz blanc'), pair, pair, line('zzz')));
  await workQueue(tools);
  assert.deepEqual(calls.map(({ usage }) => usage), ['text', 'choice']);
  assert.match(calls[1]!.text!, /2\. tarte.*cuit.*Maison/s);
  assert.doesNotMatch(calls[1]!.text!, /kcal|calorie|riz/i);
  const [rice, second, third, unknown] = await lines(entry);
  assert.deepEqual([rice, third, unknown], ['Riz blanc, cuit', 'tarte', 'zzz']);
  assert.match(second!, /^Tarte/);
});

test('I7 appel de choix échoué : le premier candidat', async () => {
  const entry = await request('repas');
  reply = (usage) => (usage === 'choice' ? failure('offline') : answer(line('tarte')));
  await workQueue(tools);
  assert.match((await lines(entry))[0]!, /^Tarte/);
});

test('I12 tuée après la réponse, elle reprend sans nouvel appel', async () => {
  const entry = await request('du riz');
  const job = (await claimAnalysis(db, now))!;
  await receiveAnswer(db, job.id, { json: answer(line('riz blanc')), model: 'essai' });
  await workQueue(tools);
  assert.deepEqual([calls.length, await lines(entry), (await state(entry))[0]], [0, ['Riz blanc, cuit'], 'done']);
});

test('I12 sans réseau : en attente, essai non compté, la suivante n’est pas tentée', async () => {
  const [entry, second] = [await request('a'), await request('b')];
  reply = () => failure('offline');
  await workQueue(tools);
  assert.deepEqual([calls.length, await state(entry), await state(second)], [1, ['waiting', 0, 'raison offline'], ['waiting', 0, null]]);
  reply = () => answer(line('riz blanc'));
  await workQueue(tools);
  assert.equal((await state(entry))[0], 'done');
});

test('I12 panne passagère : essai compté, reprise à l’heure dite, les autres passent', async () => {
  const [entry, second] = [await request('a'), await request('b')];
  reply = (_, index) => (index === 0 ? failure('busy', 90) : answer(line('riz blanc')));
  await workQueue(tools);
  assert.deepEqual([await state(entry), (await state(second))[0]], [['waiting', 1, 'raison busy'], 'done']);
  now = '2026-12-24T12:01:29.000Z';
  await workQueue(tools);
  assert.equal(calls.length, 2);
  now = '2026-12-24T12:01:31.000Z';
  await workQueue(tools);
  assert.equal((await state(entry))[0], 'done');
});

test('I12 clé refusée, crédit épuisé, refus : ratée, sans relance', async () => {
  for (const reason of ['no_key', 'key_refused', 'blocked', 'no_credit', 'refused', 'bad_answer'] as const) {
    const entry = await request('a');
    reply = () => failure(reason);
    const before = calls.length;
    await workQueue(tools);
    await workQueue(tools);
    assert.deepEqual([calls.length - before, await state(entry)], [1, ['failed', 1, `raison ${reason}`]]);
  }
});

test('I3 une réponse avec calories est ratée, sans ligne ni relance', async () => {
  const entry = await request('a');
  reply = () => answer({ ...line('riz blanc'), kcal: 155 } as AiLine);
  await workQueue(tools);
  await workQueue(tools);
  assert.deepEqual([calls.length, (await state(entry))[0], await lines(entry)], [1, 'failed', []]);
});

test('I12 aucun_aliment, illisible, ou réponse vide : ratée, avec le message de l’IA', async () => {
  const entry = await request('a');
  reply = () => ({ statut: 'aucun_aliment', message: 'Je ne vois qu’une table.', nom_entree: '', lignes: [] });
  await workQueue(tools);
  assert.deepEqual(await state(entry), ['failed', 1, 'Je ne vois qu’une table.']);
  const empty = await request('b');
  reply = () => answer();
  await workQueue(tools);
  assert.equal((await state(empty))[0], 'failed');
  assert.ok((await state(empty))[2]);
});

test('I14 une correction envoie les lignes numérotées et la phrase, puis attend l’accord', async () => {
  const entry = await request('du riz');
  reply = () => answer(line('riz blanc', { grammes: 150, quantite: 150 }));
  await workQueue(tools);
  await requestCorrection(db, entry, 'plutôt 200 g');
  reply = () => answer(line('riz blanc', { ligne: 1, grammes: 200, quantite: 200 }));
  await workQueue(tools);
  await workQueue(tools);
  assert.equal(calls.length, 2);
  assert.match(calls[1]!.text!, /1\. Riz blanc, cuit.*150.*g/);
  assert.match(calls[1]!.text!, /plutôt 200 g/);
  assert.equal((await state(entry))[0], 'answered');
  assert.equal((await entryView(db, entry))!.lines[0]!.quantity, 150);
});

test('I12 annulée pendant l’appel, sa réponse se jette ; une photo disparue le dit', async () => {
  const entry = await request('a');
  reply = async () => {
    await cancelAnalysis(db, entry);
    return answer(line('riz blanc'));
  };
  await workQueue(tools);
  assert.deepEqual([(await state(entry))[0], await lines(entry)], ['cancelled', []]);
  const gone = await request('', 'z.jpg');
  await workQueue(tools);
  assert.deepEqual([calls.length, (await state(gone))[0]], [1, 'failed']);
});

test('I12 supprimée pendant l’appel puis rendue : sa réponse, déjà payée, sert sans nouvel appel', async () => {
  const entry = await request('un plat rendu');
  let before: Snapshot;
  reply = async () => {
    before = await removeEntry(db, entry);
    return answer(line('riz blanc'));
  };
  await workQueue(tools);
  await restore(db, before!);
  now = '2026-12-24T12:05:00.000Z';
  await workQueue(tools);
  assert.deepEqual([calls.length, await lines(entry)], [1, ['Riz blanc, cuit']]);
  reply = () => answer(line('beurre doux'));
  await request('un plat rendu'); // la même phrase, notée une autre fois, repart
  await workQueue(tools);
  assert.equal(calls.length, 2);
});
