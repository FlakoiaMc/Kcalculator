import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import type { Db } from '../db/db.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { writeState } from '../db/state.ts';
import { clearDraft, draftOf, forgetDrafts, restoreDrafts, saveDraft } from './drafts.ts';
import { connect } from './live.ts';
import { openSheet, push, setDay, useNav } from './nav.ts';

let db: Db;
beforeEach(async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-24T19:00:00') });
  db = openNode();
  await openSchema(db);
  connect(db);
  await relaunch();
});
afterEach(() => mock.timers.reset());

/** iOS a fermé l'appli : seule la base reste. */
async function relaunch() {
  useNav.setState({ tab: 'home', layers: [], day: '2026-12-24', today: '2026-12-24', instant: false });
  await restoreDrafts(db);
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
const open = () => useNav.getState().layers.map((layer) => (layer.kind === 'screen' ? layer.screen : layer.sheet));
const rows = async () => (await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM app_state'))!.n;

test('D4 une recherche interrompue rouvre la feuille, l’écran du dessous, le jour affiché et le texte', async () => {
  setDay('2026-12-20');
  push({ name: 'entry', entryId: 5 });
  openSheet({ name: 'add', entryId: 5 });
  saveDraft('draft.search', 'quinoua');
  await settle();
  await relaunch();
  assert.deepEqual(open(), [{ name: 'entry', entryId: 5 }, { name: 'add', entryId: 5 }]);
  assert.equal(useNav.getState().day, '2026-12-20');
  assert.equal(draftOf('draft.search'), 'quinoua');
});

test('D4 deux saisies l’une sur l’autre reviennent ensemble', async () => {
  openSheet({ name: 'add' });
  saveDraft('draft.search', 'quinoua');
  push({ name: 'food', seedName: 'quinoua' });
  saveDraft('draft.food', { name: 'Quinoua maison' });
  await settle();
  await relaunch();
  assert.deepEqual(open(), [{ name: 'add' }, { name: 'food', seedName: 'quinoua' }]);
  assert.equal(draftOf('draft.search'), 'quinoua');
  assert.deepEqual(draftOf('draft.food'), { name: 'Quinoua maison' });
});

test('D4 une correction interrompue rouvre sa feuille ; un menu, lui, ne se rouvre pas', async () => {
  openSheet({ name: 'correction', entryId: 7 });
  saveDraft('draft.correction', { text: 'sans beurre' });
  await settle();
  await relaunch();
  assert.deepEqual(open(), [{ name: 'correction', entryId: 7 }]);
  assert.deepEqual(draftOf('draft.correction'), { text: 'sans beurre' });
  clearDraft('draft.correction');
  openSheet({ name: 'menu', title: 'Repas', actions: [] });
  saveDraft('draft.search', 'riz');
  await settle();
  await relaunch();
  assert.ok(!open().some(({ name }) => name === 'menu'));
});

test('D4 une saisie finie ou quittée exprès ne revient pas', async () => {
  openSheet({ name: 'add' });
  saveDraft('draft.search', 'quinoua');
  clearDraft('draft.search');
  await settle();
  assert.equal(await rows(), 0);
  await relaunch();
  assert.deepEqual(open(), []);
  assert.equal(draftOf('draft.search'), undefined);
});

test('D4 une frappe rapide n’écrit qu’une chose à la fois, la dernière l’emporte', async () => {
  let writes = 0;
  connect({ ...db, run: (sql, params) => (writes++, db.run(sql, params)) });
  openSheet({ name: 'add' });
  for (const text of ['q', 'qu', 'qui', 'quin', 'quino']) saveDraft('draft.search', text);
  await settle();
  assert.ok(writes <= 2, `${writes} écritures`);
  await relaunch();
  assert.equal(draftOf('draft.search'), 'quino');
});

test('D4 fermer un écran où rien n’a été saisi n’écrit rien', async () => {
  let writes = 0;
  connect({ ...db, run: (sql, params) => (writes++, db.run(sql, params)) });
  clearDraft('draft.food');
  await settle();
  assert.equal(writes, 0);
});

test('D4 au lancement, seule la base fait foi', async () => {
  saveDraft('draft.search', 'quinoua');
  await settle();
  await db.run('DELETE FROM app_state');
  await relaunch();
  assert.equal(draftOf('draft.search'), undefined);
});

test('D4 un menu ou une confirmation ne se rouvrent pas : leurs actions sont perdues', async () => {
  push({ name: 'food' });
  openSheet({ name: 'confirm', title: 'Quitter ?', action: 'Quitter', run: () => {} });
  saveDraft('draft.food', { name: 'Pain' });
  await settle();
  await relaunch();
  assert.deepEqual(open(), [{ name: 'food' }]);
});

test('J5 l’entrée née pendant la recherche est retrouvée : la suite la rejoint', async () => {
  openSheet({ name: 'add' });
  saveDraft('draft.search', 'pain');
  openSheet({ name: 'add', entryId: 12 });
  await settle();
  await relaunch();
  assert.deepEqual(open(), [{ name: 'add', entryId: 12 }]);
});

test('J5 une recherche reprise le lendemain ne complète pas l’entrée de la veille', async () => {
  openSheet({ name: 'add', section: 'dinner', entryId: 12 });
  saveDraft('draft.search', 'pain');
  await settle();
  mock.timers.setTime(Date.parse('2026-12-25T08:00:00'));
  useNav.setState({ layers: [], day: '2026-12-25', today: '2026-12-25' });
  await restoreDrafts(db);
  assert.deepEqual(open(), [{ name: 'add', section: 'breakfast' }]);
  assert.equal(useNav.getState().day, '2026-12-25');
  assert.equal(draftOf('draft.search'), 'pain');
});

test('D4 après un écran planté, aucun brouillon ne le fait replanter à la réouverture', async () => {
  openSheet({ name: 'add' });
  saveDraft('draft.search', 'quinoua');
  push({ name: 'food' });
  saveDraft('draft.food', { name: null });
  forgetDrafts();
  await settle();
  assert.equal(draftOf('draft.food'), undefined);
  assert.equal(await rows(), 0);
});

test('D4 une saisie laissée sur un écran retiré depuis s’oublie, sans rouvrir un écran vide', async () => {
  const layers = [{ id: 1, kind: 'sheet', sheet: { name: 'workout', day: '2026-12-24' } }];
  await writeState(db, 'draft.workout', { value: { minutes: 45 }, layers, day: '2026-12-24', leftOn: '2026-12-24' });
  await relaunch();
  await settle();
  assert.deepEqual(open(), []);
  assert.equal(await rows(), 0);
});
