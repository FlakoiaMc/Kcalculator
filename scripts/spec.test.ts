import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, latest } from './spec.ts';

const prd = `
- **J1** Une règle.
- **J2** Une autre.
- **S1** Une troisième.
### Étape 1 — Journal
**Contenu** : J1 à J2
### Étape 2 — Suivi
**Contenu** : S1
`;

test('la spec est le PRD de plus haut numéro', () => {
  assert.equal(latest(['doc/specs/PRD v2.md', 'doc/specs/PRD v10.md', 'doc/specs/PRD v1.md']), 'doc/specs/PRD v10.md');
});

test('une étape commencée doit citer toutes ses règles ; une étape à venir attend', () => {
  assert.deepEqual(check(prd, ['J1 le premier essai']).late, ['J2']);
  assert.deepEqual(check(prd, ['J1 J2 les deux']).late, []);
});

test('un essai qui cite une règle absente du PRD : la spec est en retard', () => {
  assert.deepEqual(check(prd, ['J1 J2 S9 une règle retirée']).unknown, ['S9']);
});

test('une règle du PRD qui n’est dans aucune étape ne serait jamais comptée', () => {
  assert.deepEqual(check(`${prd}\n- **S2** Oubliée.`, ['J1 J2']).loose, ['S2']);
});

test('une étape qui réécrit une règle déjà citée ne commence qu’avec l’une des siennes', () => {
  const next = `${prd}\n- **J3** Une neuve.\n### Étape 3 — Suite\n**Contenu** : J2, J3`;
  assert.deepEqual(check(next, ['J1 J2 les deux', 'S1 la troisième']).late, []);
  const more = next.replace('J2, J3', 'J2, J3, J4').concat('\n- **J4** Une autre.');
  assert.deepEqual(check(more, ['J1 J2 les deux', 'S1 la troisième', 'J3 commencée']).late, ['J4']);
});
