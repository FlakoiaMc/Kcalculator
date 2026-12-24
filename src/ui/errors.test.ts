import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { dismissError, errorText, showError, useError } from './errors.ts';
import { openSheet, push, useNav } from './nav.ts';

beforeEach(() => {
  dismissError();
  useNav.setState(useNav.getInitialState(), true);
});

test('erreur : le texte à copier donne l’écran, le code et le message', () => {
  const error = Object.assign(new Error('CHECK constraint failed: portions > 0'), { code: 'SQLITE_CONSTRAINT' });
  assert.equal(
    errorText(error, 'Entrée'),
    'Écran : Entrée\nCode : SQLITE_CONSTRAINT\nMessage : CHECK constraint failed: portions > 0',
  );
});

test('erreur : sans code, le nom de l’erreur ; ce qui n’est pas une erreur se lit aussi', () => {
  assert.equal(errorText(new TypeError('x is undefined'), 'Accueil'), 'Écran : Accueil\nCode : TypeError\nMessage : x is undefined');
  assert.equal(errorText('panne', 'Accueil'), 'Écran : Accueil\nCode : inconnu\nMessage : panne');
  assert.equal(errorText(undefined, 'Accueil'), 'Écran : Accueil\nCode : inconnu\nMessage : undefined');
});

test('règle 7 ni clé ni photo dans le texte à copier', () => {
  const photo = `data:image/jpeg;base64,${'/9j/4AAQSkZJRg'.repeat(40)}==`;
  const text = errorText(new Error(`refus pour sk-ant-api03-AbC_d-12 avec ${photo} à la fin`), 'Ajouter');
  assert.doesNotMatch(text, /AbC_d|AAQSk/);
  assert.match(text, /refus pour \[clé\] avec .*\[photo\] à la fin/);
});

test('erreur : le panneau nomme l’écran du dessus, sinon l’onglet', () => {
  showError(new Error('un'));
  assert.match(useError.getState().text!, /^Écran : Accueil\n/);
  dismissError();
  push({ name: 'entry', entryId: 1 });
  openSheet({ name: 'add', entryId: 1 });
  showError(new Error('deux'));
  assert.match(useError.getState().text!, /^Écran : Ajouter\n/);
});

test('erreur : la première reste affichée, les suivantes en découlent souvent', () => {
  showError(new Error('la cause'));
  showError(new Error('une suite'));
  assert.match(useError.getState().text!, /la cause/);
  dismissError();
  assert.equal(useError.getState().text, undefined);
});
