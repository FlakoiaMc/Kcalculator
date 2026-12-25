import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWorking, waitingText } from './waiting.ts';

test('I12 une carte en attente dit où en est son analyse', () => {
  const text = (state: Parameters<typeof waitingText>[0], online: boolean) => waitingText(state, online);
  assert.equal(text({ state: 'running', error: null }, true), 'Analyse en cours');
  assert.equal(text({ state: 'answered', error: null }, false), 'Analyse en cours');
  assert.equal(text({ state: 'waiting', error: null }, true), 'Analyse en cours'); // elle part, ou suit la précédente
  assert.equal(text({ state: 'waiting', error: null }, false), 'En attente du réseau');
  assert.equal(text({ state: 'waiting', error: 'Pas de réseau.' }, true), 'En attente du réseau'); // un réseau sans débit
  const busy = 'Claude ne répond pas pour le moment. Réessaie plus tard.';
  assert.equal(text({ state: 'waiting', error: busy }, true), 'Claude ne répond pas, nouvel essai bientôt');
  assert.equal(text({ state: 'waiting', error: busy }, false), 'En attente du réseau');
  assert.equal(text({ state: 'failed', error: 'Aucun aliment.' }, true), 'Analyse ratée');
  assert.equal(text({ state: 'cancelled', error: null }, true), 'À compléter');
  assert.equal(text(null, true), 'À compléter');
});

test('I18 une photo en attente dit qui la regarde, puis qui la vérifie', () => {
  const photo = (state: 'waiting' | 'running' | 'answered', checking: boolean, error: string | null = null) =>
    waitingText({ kind: 'photo', state, checking, error }, true);
  assert.equal(photo('waiting', false), 'Claude regarde la photo…');
  assert.equal(photo('running', false), 'Claude regarde la photo…');
  assert.equal(photo('answered', false), 'Claude regarde la photo…'); // ses aliments se cherchent dans la base
  assert.equal(photo('running', true), 'Claude vérifie…');
  assert.equal(photo('answered', true), 'Claude vérifie…');
  assert.equal(photo('answered', true, 'Pas de réseau.'), 'En attente du réseau'); // entre les deux lectures
  for (const text of ['Analyse en cours', 'Claude regarde la photo…', 'Claude vérifie…']) assert.ok(isWorking(text));
  for (const text of ['', 'En attente du réseau', 'Analyse ratée', 'À compléter']) assert.ok(!isWorking(text));
});
