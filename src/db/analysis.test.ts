import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTRACT_VERSION } from '../ai/contract.ts';
import type { AiAnalysis, AiLine } from '../core/ai.ts';
import { diffLines } from '../core/diff.ts';
import type { FoodInput, Quantity } from '../core/types.ts';
import {
  alternativesOf,
  analysisOf,
  applyChanges,
  approve,
  cancelAnalysis,
  claimAnalysis,
  failAnalysis,
  fillEntry,
  keptPhotos,
  knownChoice,
  postponeAnalysis,
  receiveAnswer,
  recoverAnalyses,
  rememberChoice,
  requestAnalysis,
  requestCorrection,
  retryAnalysis,
  waitForProduct,
} from './analysis.ts';
import type { Db } from './db.ts';
import { createFood } from './foods.ts';
import { addFood, copyDay, createEntry, dayView, entryView, removeLine } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { writeState } from './state.ts';

const DAY = '2026-12-24';
const NOW = '2026-12-24T12:00:00.000Z';
const NOON = { day: DAY, time: '12:30' };
const grams = (quantity: number): Quantity => ({ quantity, unit_label: 'g', unit_amount: 1 });
const input = (name: string, kcal: number): FoodInput => ({
  ...{ name, basis: 'g', unit: null, kcal, protein: 1, carbs: 1, fat: 1, fiber: null, sugars: null, salt: null },
});
const line = (nom: string, grammes: number, rest: Partial<AiLine> = {}): AiLine => ({
  ...{ ligne: 0, nom, grammes, quantite: grammes, unite: 'g', termes: [], alternatives: [], marque: '', etat: 'inconnu', origine: 'vue' },
  ...rest,
});
const answer = (...lignes: AiLine[]): AiAnalysis => ({ statut: 'ok', message: '', nom_entree: 'Déjeuner', lignes });

async function fresh() {
  const db = openNode();
  await openSchema(db);
  const [rice, butter, quinoa] = [
    await createFood(db, input('Riz blanc, cuit', 155)),
    await createFood(db, input('Beurre', 750)),
    await createFood(db, input('Quinoa, cuit', 120)),
  ];
  return { db, rice, butter, quinoa };
}
/** Prend la demande suivante et en range la réponse. */
async function received(db: Db, json: AiAnalysis) {
  const job = (await claimAnalysis(db, NOW))!;
  assert.ok(await receiveAnswer(db, job.id, { json, model: 'essai' }));
  return job;
}
const linesOf = async (db: Db, id: number) => (await entryView(db, id))!.lines;
const RICE = line('riz blanc', 150, { alternatives: ['semoule'], etat: 'cuit' });

/** Une photo analysée : riz et beurre. */
async function analysed() {
  const base = await fresh();
  const entry = await requestAnalysis(base.db, { ...NOON, name: '', photo: 'a.jpg' });
  const json = answer(RICE, line('beurre', 10, { origine: 'supposee' }));
  const { id } = await received(base.db, json);
  await fillEntry(base.db, id, json, [base.rice, base.butter]);
  return { ...base, entry };
}

test('I4 I5 la demande et son entrée s’écrivent ensemble : en attente, sans ligne', async () => {
  const { db } = await fresh();
  const text = await requestAnalysis(db, { ...NOON, name: 'riz et beurre', text: 'riz et beurre' });
  const photo = await requestAnalysis(db, { ...NOON, name: '', photo: 'a.jpg', text: 'sans sauce' });
  assert.equal((await dayView(db, DAY)).total!.pending, 2);
  const { id, ...view } = (await analysisOf(db, text))!;
  assert.deepEqual(view, { kind: 'text', state: 'waiting', text: 'riz et beurre', attempts: 0, error: null, checking: false, checked: false, answer: null });
  assert.equal((await analysisOf(db, photo))!.kind, 'photo');
  await writeState(db, 'body.photos', [{ day: DAY, file: 'corps.jpg' }]);
  assert.deepEqual(await keptPhotos(db), ['a.jpg'], 'D12 les photos de progression n’existent plus');
  await writeState(db, 'fridge.scan', { day: DAY, photos: [{ file: 'frigo.jpg' }, { file: 'porte.jpg' }], seen: [] });
  assert.deepEqual(await keptPhotos(db), ['a.jpg', 'frigo.jpg', 'porte.jpg'], 'F8 celles du dernier scan restent');
  await writeState(db, 'draft.link', { value: { address: 'https://exemple.fr/soupe', recipe: { name: 'Soupe', photo: null } } });
  assert.deepEqual(await keptPhotos(db), ['a.jpg', 'frigo.jpg', 'porte.jpg']);
  await writeState(db, 'draft.link', { value: { address: 'https://exemple.fr/soupe', recipe: { name: 'Soupe', photo: 'soupe.jpg' } } });
  assert.deepEqual(await keptPhotos(db), ['a.jpg', 'frigo.jpg', 'porte.jpg', 'soupe.jpg'], 'R13 D4 celle d’une recette lue, pas encore rangée');
  assert.equal(await analysisOf(db, await createEntry(db, NOON)), null);
});

test('étape 7 du scénario : en attente, copie, une seule analyse ouverte, pas de relance d’une réponse reçue', async () => {
  const { db, rice } = await fresh();
  for (const time of ['12:30', '16:30']) await addFood(db, await createEntry(db, { day: DAY, time }), rice, grams(100));
  const photo = await requestAnalysis(db, { day: DAY, time: '19:45', name: 'Photo à analyser', photo: 'a.jpg' });
  assert.equal((await dayView(db, DAY)).total!.pending, 1);
  const { created, pending } = await copyDay(db, DAY, '2026-12-26');
  assert.deepEqual([created.length, pending], [2, 1]);
  const second = () => db.run("INSERT INTO analysis (entry_id, kind) VALUES (?, 'photo')", [photo]);
  await assert.rejects(second, /constraint/i);
  await received(db, answer(RICE));
  await assert.rejects(second, /constraint/i);
  await retryAnalysis(db, photo);
  assert.equal((await analysisOf(db, photo))!.state, 'answered');
  assert.equal(await claimAnalysis(db, NOW), null);
});

test('I12 une à la fois, la plus ancienne d’abord ; remise à plus tard, elle attend son heure', async () => {
  const { db } = await fresh();
  const [a, b] = [await requestAnalysis(db, { ...NOON, name: 'a', text: 'a' }), await requestAnalysis(db, { ...NOON, name: 'b', text: 'b' })];
  const first = (await claimAnalysis(db, NOW))!;
  assert.deepEqual([first.entry_id, first.input_text, (await analysisOf(db, a))!.state], [a, 'a', 'running']);
  await postponeAnalysis(db, first.id, { error: 'Occupé', next: '2026-12-24T12:01:00.000Z', counted: true });
  assert.deepEqual([(await analysisOf(db, a))!.attempts, (await analysisOf(db, a))!.error], [1, 'Occupé']);
  const second = (await claimAnalysis(db, NOW))!;
  assert.equal(second.entry_id, b);
  await postponeAnalysis(db, second.id, { error: 'Pas de réseau', next: null, counted: false });
  assert.equal((await analysisOf(db, b))!.attempts, 0);
  assert.equal((await claimAnalysis(db, '2026-12-24T12:02:00.000Z'))!.entry_id, a);
});

test('I12 « running » depuis plus de 2 min redevient « waiting »', async () => {
  const { db } = await fresh();
  const entry = await requestAnalysis(db, { ...NOON, name: 'a', text: 'a' });
  await claimAnalysis(db, NOW);
  await recoverAnalyses(db, '2026-12-24T12:01:59.000Z');
  assert.equal((await analysisOf(db, entry))!.state, 'running');
  await recoverAnalyses(db, '2026-12-24T12:02:01.000Z');
  assert.equal((await analysisOf(db, entry))!.state, 'waiting');
});

test('I13 réponse brute, modèle et version gardés dès l’arrivée ; annulée entre-temps, la réponse se jette', async () => {
  const { db } = await fresh();
  const entry = await requestAnalysis(db, { ...NOON, name: 'riz', text: 'riz' });
  await received(db, answer(RICE));
  const row = await db.get('SELECT state, model, contract_version, response FROM analysis');
  assert.deepEqual(row, { state: 'answered', model: 'essai', contract_version: CONTRACT_VERSION, response: JSON.stringify(answer(RICE)) });
  const other = await requestAnalysis(db, { ...NOON, name: 'riz', text: 'riz' });
  const job = (await claimAnalysis(db, NOW))!;
  await cancelAnalysis(db, other);
  assert.equal(await receiveAnswer(db, job.id, { json: {}, model: 'essai' }), false);
  assert.equal((await analysisOf(db, other))!.state, 'cancelled');
  assert.equal((await analysisOf(db, entry))!.state, 'answered');
});

test('I8 I9 I11 les lignes : rang de la réponse, origine, « ≈ », nom de la photo ; sans aliment, « ? »', async () => {
  const { db, rice } = await fresh();
  const entry = await requestAnalysis(db, { ...NOON, name: '', photo: 'a.jpg' });
  const json = answer(RICE, line('sauce maison', 30, { origine: 'supposee' }));
  const { id } = await received(db, json);
  await fillEntry(db, id, json, [rice, null]);
  await fillEntry(db, id, json, [rice, null]); // déjà faite : sans effet
  const view = (await entryView(db, entry))!;
  assert.deepEqual([view.entry.name, view.entry.needs_review, view.lines.length], ['Déjeuner', 1, 2]);
  assert.deepEqual(
    view.lines.map((l) => [l.position, l.food_id, l.name, l.origin, l.quantity, l.kcal]),
    [[0, rice, 'Riz blanc, cuit', 'seen', 150, 155], [1, null, 'sauce maison', 'assumed', 30, null]],
  );
  assert.equal((await analysisOf(db, entry))!.state, 'done');
  await approve(db, entry);
  assert.equal((await entryView(db, entry))!.entry.needs_review, 0);
});

test('I4 une phrase garde son texte pour nom', async () => {
  const { db, rice } = await fresh();
  const entry = await requestAnalysis(db, { ...NOON, name: 'du riz', text: 'du riz' });
  const { id } = await received(db, answer(RICE));
  await fillEntry(db, id, answer(RICE), [rice]);
  assert.equal((await entryView(db, entry))!.entry.name, 'du riz');
});

test('I12 une ligne saisie à la main annule l’attente ; une réponse déjà là ne s’y ajoute pas', async () => {
  const { db, rice } = await fresh();
  const entry = await requestAnalysis(db, { ...NOON, name: 'riz', text: 'riz' });
  const { id } = await received(db, answer(RICE));
  await addFood(db, entry, rice, grams(80));
  assert.equal((await analysisOf(db, entry))!.state, 'cancelled');
  await fillEntry(db, id, answer(RICE), [rice]);
  assert.equal((await linesOf(db, entry)).length, 1);
  await retryAnalysis(db, entry);
  assert.equal((await analysisOf(db, entry))!.state, 'cancelled');
  // Une ligne née d'ailleurs, un code en attente par exemple : la file s'en aperçoit.
  const other = await requestAnalysis(db, { ...NOON, name: 'riz', text: 'riz' });
  await db.run("INSERT INTO entry_line (entry_id, position, name, quantity) VALUES (?, 0, 'Produit', 100)", [other]);
  assert.equal(await claimAnalysis(db, NOW), null);
  assert.equal((await analysisOf(db, other))!.state, 'cancelled');
});

test('I12 « Reprendre » une analyse ratée la remet en attente, sans erreur ni essai compté', async () => {
  const { db } = await fresh();
  const entry = await requestAnalysis(db, { ...NOON, name: 'x', text: 'x' });
  await failAnalysis(db, (await claimAnalysis(db, NOW))!.id, 'Rien à manger.');
  assert.deepEqual([(await analysisOf(db, entry))!.state, (await analysisOf(db, entry))!.error], ['failed', 'Rien à manger.']);
  assert.equal(await claimAnalysis(db, NOW), null);
  await retryAnalysis(db, entry);
  const { state, error, attempts } = (await analysisOf(db, entry))!;
  assert.deepEqual([state, error, attempts], ['waiting', null, 0]);
  await cancelAnalysis(db, entry); // « Saisir à la main »
  await retryAnalysis(db, entry);
  assert.equal((await analysisOf(db, entry))!.state, 'waiting');
});

test('I10 les alternatives suivent le rang ; une ligne ajoutée après un retrait n’en hérite pas', async () => {
  const { db, entry, butter } = await analysed();
  const [rice, fat] = await linesOf(db, entry);
  assert.deepEqual([await alternativesOf(db, rice!.id), await alternativesOf(db, fat!.id)], [['semoule'], []]);
  await removeLine(db, fat!.id);
  const mine = await addFood(db, entry, butter, grams(5));
  assert.equal((await linesOf(db, entry)).at(-1)!.position, 2);
  assert.deepEqual(await alternativesOf(db, mine), []);
});

test('I10 le choix de l’utilisateur se retient par nom, état et marque ; rien pour une ligne à lui', async () => {
  const { db, entry, quinoa, rice } = await analysed();
  const [first] = await linesOf(db, entry);
  assert.equal(await knownChoice(db, RICE), null);
  await rememberChoice(db, first!.id, quinoa);
  assert.equal(await knownChoice(db, { ...RICE, nom: 'Riz  Blanc' }), quinoa);
  assert.equal(await knownChoice(db, { ...RICE, etat: 'cru' }), null);
  await rememberChoice(db, first!.id, rice);
  assert.equal(await knownChoice(db, RICE), rice);
  const mine = await addFood(db, entry, quinoa, grams(5));
  await rememberChoice(db, mine, quinoa);
  assert.equal((await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM food_match'))!.n, 1);
});

test('I14 applique les différences cochées, elles seules, et clôt la correction', async () => {
  const { db, entry } = await analysed();
  await requestCorrection(db, entry, 'du quinoa, sans beurre, et du riz');
  const json = answer(line('quinoa', 200, { ligne: 1, etat: 'cuit' }), line('riz blanc', 50, { etat: 'cuit' }));
  await received(db, json);
  assert.equal((await analysisOf(db, entry))!.kind, 'correction');
  assert.equal((await linesOf(db, entry)).length, 2);
  const changes = diffLines(await linesOf(db, entry), json.lignes);
  assert.deepEqual(changes.map(({ kind }) => kind), ['changed', 'removed', 'added']);
  await applyChanges(db, entry, changes.map((c) => ({ ...c, checked: c.kind !== 'removed' })));
  await applyChanges(db, entry, changes); // double toucher
  const lines = await linesOf(db, entry);
  assert.deepEqual(lines.map((l) => [l.name, l.quantity, l.kcal]), [['Beurre', 10, 750], ['Quinoa, cuit', 200, 120], ['Riz blanc, cuit', 50, 155]]);
  assert.deepEqual(await alternativesOf(db, lines[1]!.id), []); // celles du riz ne valent plus
  const { entry: after } = (await entryView(db, entry))!;
  assert.equal(after.needs_review, 0);
  assert.equal((await analysisOf(db, entry))!.state, 'done');
});

test('I14 un poids corrigé garde l’aliment et sa place ; une ligne seule absorbe les portions (J4) ; plus aucune, l’entrée part (J1)', async () => {
  const { db, entry, rice } = await analysed();
  await db.run('UPDATE entry SET portions = 2 WHERE id = ?', [entry]);
  await requestCorrection(db, entry, '100 g de riz, sans beurre');
  await received(db, answer(line('riz blanc', 100, { ligne: 1, origine: 'donnee' })));
  const view = (await analysisOf(db, entry))!;
  await applyChanges(db, entry, diffLines(await linesOf(db, entry), view.answer?.lignes ?? [line('riz blanc', 100, { ligne: 1, origine: 'donnee' })]));
  const [only, ...rest] = await linesOf(db, entry);
  assert.deepEqual([only!.food_id, only!.position, only!.quantity, only!.origin, rest.length], [rice, 0, 100, 'given', 0]); // 100 g dans ma part (J3)
  assert.equal((await entryView(db, entry))!.entry.portions, 1);
  await requestCorrection(db, entry, 'rien');
  await received(db, answer(line('eau', 100)));
  await applyChanges(db, entry, diffLines(await linesOf(db, entry), []));
  assert.equal(await entryView(db, entry), null);
});

test('I14 une nouvelle phrase remplace la correction en cours', async () => {
  const { db, entry } = await analysed();
  await requestCorrection(db, entry, 'une');
  await requestCorrection(db, entry, 'deux');
  assert.equal((await analysisOf(db, entry))!.text, 'deux');
  await cancelAnalysis(db, entry);
  assert.equal((await analysisOf(db, entry))!.state, 'cancelled');
  assert.equal((await linesOf(db, entry)).length, 2);
});

test('P8 I11 une ligne sans aliment attend son produit, au même poids ; une ligne à valeurs ne bouge pas', async () => {
  const { db, rice } = await fresh();
  const entry = await requestAnalysis(db, { ...NOON, name: 'goûter', text: 'goûter' });
  const json = answer(RICE, line('xqzwv', 80));
  const { id } = await received(db, json);
  await fillEntry(db, id, json, [rice, null]);
  const [known, unknown] = await linesOf(db, entry);
  assert.equal(await waitForProduct(db, known!.id, '3017620422003'), false);
  assert.equal(await waitForProduct(db, unknown!.id, '3017620422003'), true);
  const lines = await linesOf(db, entry);
  assert.deepEqual(lines.map((l) => [l.name, l.barcode, l.quantity, l.kcal]), [
    ['Riz blanc, cuit', null, 150, 155],
    ['Produit 3017620422003', '3017620422003', 80, null],
  ]);
  assert.equal((await entryView(db, entry))!.entry.needs_review, 0);
});
