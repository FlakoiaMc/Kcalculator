import assert from 'node:assert/strict';
import { test } from 'node:test';
import { axisOf, closesSheet, pageAfter, settleRow, velocityOf } from './gesture.ts';

test('geste : le sens se décide après 8 px ; à égalité, le défilement vertical gagne', () => {
  assert.equal(axisOf(5, -5), null);
  assert.equal(axisOf(-12, 4), 'x');
  assert.equal(axisOf(6, 12), 'y');
  assert.equal(axisOf(10, -10), 'y');
});

test('geste : la vitesse se lit sur les 80 dernières millisecondes', () => {
  const steady = [{ at: 0, x: 0 }, { at: 40, x: -20 }, { at: 80, x: -60 }];
  assert.equal(velocityOf(steady, 80), -0.75);
  assert.equal(velocityOf(steady, 300), 0, 'le doigt s’est arrêté avant de lâcher');
  assert.equal(velocityOf([{ at: 0, x: 0 }], 0), 0);
  const late = [{ at: 0, x: 0 }, { at: 900, x: -100 }, { at: 950, x: -110 }];
  assert.equal(velocityOf(late, 950), -0.2, 'le début lent ne compte plus');
});

test('J15 rangée : un long balayage agit, un court découvre le bouton, un petit écart se referme', () => {
  const width = 358;
  assert.equal(settleRow(-200, 0, width), 'run');
  assert.equal(settleRow(-100, 0, width), 'open');
  assert.equal(settleRow(-30, 0, width), 'closed');
  assert.equal(settleRow(40, 0, width), 'closed');
});

test('J15 rangée : un geste vif vers la gauche ouvre, revenir vers la droite annule toujours', () => {
  assert.equal(settleRow(-30, -0.6, 358), 'open');
  assert.equal(settleRow(-200, 0.6, 358), 'closed');
});

test('J10 semaine : le tiers de la largeur ou un geste vif change de page, dans le sens du doigt', () => {
  assert.equal(pageAfter(-140, 0, 390), 1);
  assert.equal(pageAfter(140, 0, 390), -1);
  assert.equal(pageAfter(-60, 0, 390), 0);
  assert.equal(pageAfter(-40, -0.5, 390), 1);
  assert.equal(pageAfter(40, 0.5, 390), -1);
  assert.equal(pageAfter(-140, 0.5, 390), 0, 'le doigt est revenu');
});

test('feuille : le tiers de sa hauteur ou un geste vif vers le bas la ferme', () => {
  assert.equal(closesSheet(250, 0, 700), true);
  assert.equal(closesSheet(100, 0, 700), false);
  assert.equal(closesSheet(60, 0.8, 700), true);
  assert.equal(closesSheet(250, -0.5, 700), false, 'elle remonte');
  assert.equal(closesSheet(-20, 0.8, 700), false);
});
