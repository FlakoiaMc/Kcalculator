import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Db } from './db.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import {
  activateSetup, activeSetup, applyProposal, deleteSetup, duplicateSetup, freeName, isNameTaken, listSetups, renameSetup,
  type Proposal,
} from './setups.ts';
import { saveTargets, targetOn } from './targets.ts';

const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const KEEP = { kcal: 2451, protein: 144, carbs: 271, fat: 88 };
const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const LOW = { kcal: 1800, protein: 150, carbs: 143, fat: 70 };
const PROPOSAL: Proposal = {
  ...{ target: CUT, goal: 'cut', delta: -0.2, sport_mode: 'daily', setupId: null },
  trace: {
    ...{ day: TODAY, kg: 80.04, bmr: 1780, nap: 1.377, dej: 2451.2 },
    ...{ protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false },
  },
};

/** « Mes cibles », actif depuis hier. */
const started = async () => {
  const db = openNode();
  await openSchema(db);
  await saveTargets(db, KEEP, YESTERDAY);
  return { db, mine: (await activeSetup(db))!.id };
};
const periods = (db: Db) => db.all('SELECT * FROM target_period ORDER BY from_day');
const names = async (db: Db) => (await listSetups(db)).map((s) => s.name);

test('C7 un nom se compare sans accents, ni casse, ni espaces de bord ; le sien reste permis', async () => {
  const { db, mine } = await started();
  await renameSetup(db, mine, '  Sèche ');
  assert.deepEqual(await names(db), ['Sèche']);
  assert.deepEqual([await isNameTaken(db, ' SECHE '), await isNameTaken(db, 'Sèches')], [true, false]);
  assert.equal(await isNameTaken(db, 'seche', mine), false);
});

test('C7 un nom pris reçoit un numéro : « Sèche 2 », puis « Sèche 3 »', async () => {
  const { db, mine } = await started();
  assert.equal(await freeName(db, ' Sèche '), 'Sèche');
  await renameSetup(db, mine, 'seche');
  assert.equal(await freeName(db, 'Sèche'), 'Sèche 2');
  const second = await duplicateSetup(db, mine);
  await renameSetup(db, second, 'SÈCHE 2');
  assert.equal(await freeName(db, 'Sèche'), 'Sèche 3');
  assert.equal(await freeName(db, 'Sèche 2'), 'Sèche 3');
});

test('C7 dupliquer copie tout sauf le nom, sans activer', async () => {
  const { db } = await started();
  const cut = await applyProposal(db, PROPOSAL, CUT, TODAY);
  const before = await periods(db);
  const copy = await duplicateSetup(db, cut);
  const [source, twin] = [cut, copy].map((id) => ({ id }));
  const all = await listSetups(db);
  const of = (id: number) => all.find((s) => s.id === id)!;
  assert.deepEqual(of(twin!.id), { ...of(source!.id), id: copy, name: 'Sèche 2' });
  assert.deepEqual(await periods(db), before);
});

test('C7 renommer vers un nom pris ou vide est refusé, sans rien changer', async () => {
  const { db, mine } = await started();
  const copy = await duplicateSetup(db, mine);
  await assert.rejects(renameSetup(db, copy, 'MES CIBLES'));
  await assert.rejects(renameSetup(db, copy, '  '));
  assert.deepEqual(await names(db), ['Mes cibles', 'Mes cibles 2']);
});

test('C7 la liste met l’actif en tête, puis suit les noms', async () => {
  const { db, mine } = await started();
  for (const name of ['Zen', 'Été', 'Sèche 10', 'Sèche 2']) await renameSetup(db, await duplicateSetup(db, mine), name);
  assert.deepEqual(await names(db), ['Mes cibles', 'Été', 'Sèche 2', 'Sèche 10', 'Zen']);
});

test('C7 l’actif ne se supprime pas', async () => {
  const { db, mine } = await started();
  await assert.rejects(deleteSetup(db, mine));
  assert.deepEqual(await names(db), ['Mes cibles']);
});

test('C8 activer vaut dès aujourd’hui ; le setup supprimé ensuite laisse hier intact', async () => {
  const { db, mine } = await started();
  const [past] = await periods(db);
  const cut = await duplicateSetup(db, mine);
  await db.run('UPDATE setup SET kcal = 1961, protein = 192, carbs = 136, fat = 72 WHERE id = ?', [cut]);
  await activateSetup(db, cut, TODAY);
  assert.equal((await activeSetup(db))!.id, cut);
  assert.deepEqual([(await periods(db)).length, (await periods(db))[0]], [2, past]);
  await deleteSetup(db, mine);
  assert.deepEqual(await targetOn(db, YESTERDAY), { ...past, setup_id: null });
  assert.equal((await targetOn(db, TODAY))!.kcal, 1961);
});

test('C8 deux activations le même jour : une seule ligne ; le plafond du report suit', async () => {
  const { db, mine } = await started();
  await db.run('UPDATE target_period SET rollover_cap = 200');
  const copy = await duplicateSetup(db, mine);
  await activateSetup(db, copy, TODAY);
  await activateSetup(db, mine, TODAY);
  const rows = await periods(db);
  assert.deepEqual(rows.map((r) => [r.from_day, r.setup_id, r.rollover_cap]), [[YESTERDAY, mine, 200], [TODAY, mine, 200]]);
  await assert.rejects(activateSetup(db, 999, TODAY));
  assert.deepEqual(await periods(db), rows);
});

test('C18 « Utiliser » crée le setup au nom de l’objectif, garde la trace, l’active et pèse (C10)', async () => {
  const { db } = await started();
  const [past] = await periods(db);
  const id = await applyProposal(db, PROPOSAL, CUT, TODAY);
  assert.deepEqual(await activeSetup(db), {
    ...{ id, name: 'Sèche', goal: 'cut', ...CUT, sport_mode: 'daily', delta: -0.2 },
    ...{ origin: 'estimated', estimate: PROPOSAL.trace },
  });
  assert.deepEqual(await periods(db), [
    past,
    {
      ...{ from_day: TODAY, setup_id: id, setup_name: 'Sèche', ...CUT },
      ...{ sport_mode: 'daily', delta: -0.2, rollover_cap: 0 },
    },
  ]);
  assert.deepEqual(await db.all('SELECT day, kg FROM weighing'), [{ day: TODAY, kg: 80 }]);
  await applyProposal(db, PROPOSAL, CUT, TODAY);
  assert.equal((await activeSetup(db))!.name, 'Sèche 2');
});

test('C10 S1 un poids repris de la dernière pesée ne se pèse pas une seconde fois', async () => {
  const { db } = await started();
  await applyProposal(db, { ...PROPOSAL, alreadyWeighed: true }, CUT, TODAY);
  assert.equal((await activeSetup(db))!.estimate!.kg, PROPOSAL.trace.kg);
  assert.deepEqual(await db.all('SELECT * FROM weighing'), []);
});

test('C18 « Utiliser » depuis Cibles remplit le setup donné, qui garde son nom', async () => {
  const { db, mine } = await started();
  assert.equal(await applyProposal(db, { ...PROPOSAL, setupId: mine }, CUT, TODAY), mine);
  const { name, kcal, origin, goal } = (await activeSetup(db))!;
  assert.deepEqual([name, kcal, origin, goal], ['Mes cibles', 1961, 'estimated', 'cut']);
  assert.equal((await targetOn(db, YESTERDAY))!.kcal, 2451);
});

test('C18 « Ajuster » : des nombres changés font un setup ajusté, avec la trace du calcul', async () => {
  const { db } = await started();
  await applyProposal(db, PROPOSAL, LOW, TODAY);
  const { kcal, origin, estimate } = (await activeSetup(db))!;
  assert.deepEqual([kcal, origin, estimate], [1800, 'adjusted', PROPOSAL.trace]);
});

test('C18 une proposition refusée ne laisse ni setup, ni cible, ni pesée', async () => {
  const { db } = await started();
  const before = [await listSetups(db), await periods(db)];
  await assert.rejects(applyProposal(db, PROPOSAL, { ...CUT, kcal: 2964 }, TODAY));
  await assert.rejects(applyProposal(db, { ...PROPOSAL, setupId: 999 }, CUT, TODAY));
  await assert.rejects(applyProposal(db, { ...PROPOSAL, trace: { ...PROPOSAL.trace, kg: 400 } }, CUT, TODAY));
  assert.deepEqual([await listSetups(db), await periods(db)], before);
  assert.deepEqual(await db.all('SELECT * FROM weighing'), []);
});

test('C4 enregistrer Cibles modifie le setup actif, quel que soit son nom', async () => {
  const { db, mine } = await started();
  const copy = await duplicateSetup(db, mine);
  await renameSetup(db, copy, 'Vacances');
  await activateSetup(db, copy, TODAY);
  await saveTargets(db, LOW, TODAY);
  assert.deepEqual((await listSetups(db)).map((s) => [s.name, s.kcal, s.origin]), [
    ['Vacances', 1800, 'manual'],
    ['Mes cibles', 2451, 'manual'],
  ]);
  assert.equal((await targetOn(db, TODAY))!.setup_name, 'Vacances');
});

test('C8 un setup estimé changé à la main devient ajusté et garde sa trace ; sans changement, il reste estimé', async () => {
  const { db } = await started();
  await applyProposal(db, PROPOSAL, CUT, YESTERDAY);
  await saveTargets(db, CUT, TODAY);
  assert.equal((await activeSetup(db))!.origin, 'estimated');
  await saveTargets(db, LOW, TODAY);
  const { origin, estimate, kcal } = (await activeSetup(db))!;
  assert.deepEqual([origin, estimate, kcal], ['adjusted', PROPOSAL.trace, 1800]);
  assert.equal((await targetOn(db, YESTERDAY))!.kcal, 1961);
});
