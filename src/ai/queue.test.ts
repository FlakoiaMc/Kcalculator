import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { AiAnalysis, AiLine } from '../core/ai.ts';
import { analysisOf, cancelAnalysis, claimAnalysis, leaveCheck, receiveAnswer, requestAnalysis, requestCorrection, retryAnalysis, startCheck } from '../db/analysis.ts';
import type { Db } from '../db/db.ts';
import { createFood } from '../db/foods.ts';
import { entryView, removeEntry, restore, type Snapshot } from '../db/journal.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { prepare } from '../core/search.ts';
import { foodItems } from '../db/foods.ts';
import { writeState } from '../db/state.ts';
import { connect } from '../ui/live.ts';
import { AiError, type AiReason, type AiUsage } from './client.ts';
import { AI_USE } from './options.ts';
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
  await writeState(db, AI_USE, { check: false });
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

// ------------------------------------------------------------- La relecture d'une photo (I18)

const usages = () => calls.map(({ usage }) => usage);
const named = async (entry: number) => {
  const { entry: { name }, lines } = (await entryView(db, entry))!;
  return [name, ...lines.map((l) => `${l.name} ${l.quantity * l.unit_amount}`)];
};

test('I18 une photo se lit deux fois : même image, liste numérotée ; l’entrée se remplit une fois, sous le nom corrigé', async () => {
  const entry = await request('sans sauce', 'a.jpg');
  let seen: string[] | undefined;
  reply = async (usage) => {
    if (usage === 'photo') return answer(line('riz blanc'), line('zzz'), line('beurre doux'));
    seen = await lines(entry);
    return { ...answer(line('riz blanc', { ligne: 1, grammes: 180, quantite: 180 }), line('beurre demi-sel', { ligne: 3, grammes: 10, quantite: 10 })), nom_entree: 'Riz au beurre' };
  };
  await workQueue(tools);
  assert.deepEqual(usages(), ['photo', 'check']);
  assert.ok(calls[1]!.photo);
  assert.match(calls[1]!.text!, /sans sauce/);
  assert.match(calls[1]!.text!, /^1\. riz blanc .*Riz blanc, cuit$/m);
  assert.deepEqual(seen, [], 'rien ne s’écrit avant la relecture');
  assert.deepEqual(await named(entry), ['Riz au beurre', 'Riz blanc, cuit 180', 'Beurre demi-sel 10']);
  assert.equal((await analysisOf(db, entry))!.checked, true);
  await workQueue(tools);
  assert.equal(calls.length, 2);
});

test('I18 seules les lignes nouvelles ou renommées se cherchent de nouveau', async () => {
  const entry = await request('', 'a.jpg');
  const [tart, rice] = [line('tarte'), line('riz blanc')];
  reply = (usage, index) => (index === 0 ? answer(rice, tart) : usage === 'choice' ? { choix: [{ ligne: 2, candidat: 2 }] } : answer(line('beurre doux'), { ...tart, ligne: 2 }));
  await workQueue(tools);
  assert.deepEqual(usages(), ['photo', 'check', 'choice']); // la tarte ne se départage qu'une fois, à la fin
  assert.match(calls[1]!.text!, /^1\. riz blanc.*aliment de la base : Riz blanc, cuit$/m);
  const first = calls[1]!.text!.match(/^2\. tarte.*aliment de la base : (.*) \(à confirmer\)$/m)![1]!;
  const second = calls[2]!.text!.match(/^ {2}2\. (.*)$/m)![1]!;
  assert.doesNotMatch(calls[2]!.text!, /riz|beurre/i);
  assert.notEqual(second, first);
  assert.deepEqual(await lines(entry), ['Beurre doux', second]);
});

test('I13 I18 un seul choix payé, que la relecture tarde, échoue ou soit coupée dans les options', async () => {
  const tart = answer(line('tarte'));
  const entry = await request('', 'a.jpg');
  reply = (usage) => (usage === 'photo' ? tart : failure('offline'));
  for (let i = 0; i < 3; i++) await workQueue(tools);
  assert.deepEqual(usages(), ['photo', 'check', 'check', 'check']);
  reply = (usage) => (usage === 'choice' ? { choix: [{ ligne: 1, candidat: 2 }] } : failure('busy'));
  await workQueue(tools);
  assert.deepEqual(usages().slice(4), ['check', 'choice']);
  assert.match((await lines(entry))[0]!, /^Tarte/);
  await writeState(db, AI_USE, { check: false });
  calls = [];
  await request('', 'a.jpg');
  reply = (usage) => (usage === 'choice' ? { choix: [] } : tart);
  await workQueue(tools);
  assert.deepEqual(usages(), ['photo', 'choice']);
});

test('I13 I18 tuée pendant le choix, après une relecture sans résultat : elle ne se repaie pas', async () => {
  const entry = await request('', 'a.jpg');
  const job = (await claimAnalysis(db, now))!;
  await receiveAnswer(db, job.id, { json: answer(line('tarte')), model: 'essai' });
  await startCheck(db, job.id, now);
  await leaveCheck(db, job.id, null);
  const { checking, checked } = (await analysisOf(db, entry))!;
  assert.deepEqual([checking, checked], [true, false]);
  reply = () => ({ choix: [{ ligne: 1, candidat: 1 }] });
  await workQueue(tools);
  assert.deepEqual([usages(), (await state(entry))[0], (await analysisOf(db, entry))!.checked], [['choice'], 'done', false]);
});

test('I13 supprimée pendant le choix puis rendue : le choix ne se repaie pas', async () => {
  const entry = await request('', 'a.jpg');
  let before: Snapshot;
  reply = async (usage) => {
    if (usage !== 'choice') return answer(line('tarte', { ligne: usage === 'check' ? 1 : 0 }));
    before = await removeEntry(db, entry);
    return { choix: [{ ligne: 1, candidat: 1 }] };
  };
  await workQueue(tools);
  await restore(db, before!);
  await workQueue(tools);
  assert.deepEqual([usages(), (await state(entry))[0]], [['photo', 'check', 'choice'], 'done']);
});

test('I13 « Saisir à la main » pendant la relecture, puis « Reprendre » : aucune lecture ne se repaie', async () => {
  for (const early of [true, false]) {
    const entry = await request(`reprise ${early}`, 'a.jpg');
    calls = [];
    reply = async (usage) => {
      if (usage === 'check') {
        await cancelAnalysis(db, entry);
        if (early) await retryAnalysis(db, entry); // avant même l'arrivée de la relecture
      }
      return answer(line('riz blanc', { ligne: usage === 'check' ? 1 : 0, grammes: usage === 'check' ? 180 : 100 }));
    };
    await workQueue(tools);
    if (!early) await retryAnalysis(db, entry);
    await workQueue(tools);
    assert.deepEqual([usages(), await named(entry)], [['photo', 'check'], ['Repas', 'Riz blanc, cuit 180']]);
  }
});

test('I18 la relecture échoue, refuse, se coupe ou ne voit rien : la première lecture sert', async () => {
  const bad = [failure('refused'), failure('busy', 90), failure('bad_answer'), { statut: 'ok' }, answer({ ...line('riz'), kcal: 155 } as AiLine), { ...answer(), statut: 'illisible' }];
  for (const second of bad) {
    const entry = await request('', 'a.jpg');
    calls = [];
    reply = (usage) => (usage === 'photo' ? answer(line('riz blanc')) : second);
    await workQueue(tools);
    await workQueue(tools);
    assert.deepEqual([usages(), await named(entry)], [['photo', 'check'], ['Repas', 'Riz blanc, cuit 100']]);
    const view = (await analysisOf(db, entry))!;
    assert.deepEqual([view.state, view.checked, view.error], ['done', false, null]);
  }
});

test('I18 sans réseau entre les deux lectures : elle attend, puis reprend à la relecture', async () => {
  const [entry, next] = [await request('', 'a.jpg'), await request('du riz')];
  reply = (usage) => (usage === 'photo' ? answer(line('riz blanc')) : failure('offline'));
  assert.equal(await workQueue(tools), true);
  assert.deepEqual([usages(), await lines(entry)], [['photo', 'check'], []]);
  const view = (await analysisOf(db, entry))!;
  assert.deepEqual([view.state, view.error, view.checked], ['answered', 'raison offline', false]);
  reply = () => answer(line('riz blanc', { ligne: 1 }));
  await workQueue(tools);
  assert.deepEqual(usages(), ['photo', 'check', 'check', 'text']);
  assert.deepEqual([await lines(entry), await lines(next)], [['Riz blanc, cuit'], ['Riz blanc, cuit']]);
});

test('I18 tuée pendant la relecture, elle la reprend sans repayer la première lecture', async () => {
  const entry = await request('', 'a.jpg');
  const job = (await claimAnalysis(db, now))!;
  await receiveAnswer(db, job.id, { json: answer(line('riz blanc')), model: 'essai' });
  await startCheck(db, job.id, now);
  assert.equal((await analysisOf(db, entry))!.checking, true);
  reply = () => answer(line('riz blanc', { ligne: 1, grammes: 120, quantite: 120 }));
  await workQueue(tools);
  assert.deepEqual([usages(), await named(entry)], [['check'], ['Repas', 'Riz blanc, cuit 120']]);
});

test('I18 option éteinte : une seule lecture ; doublons réunis et poids nuls retirés quand même', async () => {
  await writeState(db, AI_USE, { check: false });
  const entry = await request('', 'a.jpg');
  reply = () => answer(line('riz blanc'), line('beurre doux', { grammes: 0, quantite: 0 }), line('riz blanc', { grammes: 50, quantite: 50 }));
  await workQueue(tools);
  assert.deepEqual([usages(), await named(entry)], [['photo'], ['Repas', 'Riz blanc, cuit 150']]);
  assert.equal((await analysisOf(db, entry))!.checked, false);
});

test('I18 saisie à la main pendant la relecture : sa réponse se jette', async () => {
  const entry = await request('', 'a.jpg');
  reply = async (usage) => {
    if (usage === 'check') await cancelAnalysis(db, entry);
    return answer(line('riz blanc', { ligne: usage === 'check' ? 1 : 0 }));
  };
  await workQueue(tools);
  assert.deepEqual([(await state(entry))[0], await lines(entry)], ['cancelled', []]);
});

test('I12 I18 supprimée pendant la relecture puis rendue : aucune des deux lectures ne se repaie', async () => {
  const entry = await request('gardée', 'a.jpg');
  let before: Snapshot;
  reply = async (usage) => {
    if (usage === 'check') before = await removeEntry(db, entry);
    return answer(line('riz blanc', { ligne: usage === 'check' ? 1 : 0 }));
  };
  await workQueue(tools);
  await restore(db, before!);
  await workQueue(tools);
  assert.deepEqual([usages(), await lines(entry)], [['photo', 'check'], ['Riz blanc, cuit']]);
});
