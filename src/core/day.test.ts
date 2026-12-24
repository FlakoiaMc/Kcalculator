import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { addDays, dayLong, dayOf, daysBetween, dayTitle, monthGrid, timeOf, weekOf } from './day.ts';

// L'heure change à Paris le 29 mars et le 25 octobre 2026.
beforeEach(() => {
  process.env.TZ = 'Europe/Paris';
});

test('D5 le jour et l’heure sont ceux de l’iPhone, pas ceux de Londres', () => {
  const justAfterMidnight = new Date('2026-12-24T23:05:00Z');
  assert.equal(dayOf(justAfterMidnight), '2026-12-25');
  assert.equal(timeOf(justAfterMidnight), '00:05');
  const summerEvening = new Date('2026-07-01T21:59:59Z');
  assert.equal(dayOf(summerEvening), '2026-07-01');
  assert.equal(timeOf(summerEvening), '23:59');
});

test('D5 le jour passe à minuit, le 31 décembre compris', () => {
  assert.equal(dayOf(new Date('2026-12-31T22:59:59Z')), '2026-12-31');
  assert.equal(dayOf(new Date('2026-12-31T23:00:00Z')), '2027-01-01');
});

test('D5 ajouter des jours ne saute ni ne double aucun jour', () => {
  assert.equal(addDays('2026-12-24', -1), '2026-12-23');
  assert.equal(addDays('2026-12-24', 0), '2026-12-24');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addDays('2026-03-28', 1), '2026-03-29'); // jour de 23 h
  assert.equal(addDays('2026-03-29', 1), '2026-03-30');
  assert.equal(addDays('2026-10-24', 1), '2026-10-25'); // jour de 25 h
  assert.equal(addDays('2026-10-25', 1), '2026-10-26');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2028-02-29', 1), '2028-03-01');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
});

test('D6 le nombre de jours entre deux dates est entier, changement d’heure compris', () => {
  assert.equal(daysBetween('2026-11-20', '2026-12-24'), 34);
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2);
  assert.equal(daysBetween('2026-10-24', '2026-10-26'), 2);
  assert.equal(daysBetween('2026-12-24', '2026-12-24'), 0);
  assert.equal(daysBetween('2026-12-24', '2026-12-22'), -2);
  assert.equal(daysBetween('2026-01-01', '2027-01-01'), 365);
});

test('J10 une semaine va du lundi au dimanche', () => {
  const week = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];
  for (const day of ['2026-12-21', '2026-12-24', '2026-12-27']) assert.deepEqual(weekOf(day), week, day);
  assert.deepEqual([weekOf('2027-01-01')[0], weekOf('2027-01-01')[6]], ['2026-12-28', '2027-01-03']);
  assert.deepEqual([weekOf('2026-03-29')[0], weekOf('2026-03-29')[6]], ['2026-03-23', '2026-03-29']);
});

test('J10 le calendrier d’un mois se lit en semaines entières', () => {
  const edges = (month: string) => {
    const grid = monthGrid(month);
    assert.ok(grid.every((week) => week.length === 7));
    return [grid.length, grid[0]![0], grid.at(-1)![6]];
  };
  assert.deepEqual(edges('2026-12'), [5, '2026-11-30', '2027-01-03']);
  assert.deepEqual(edges('2027-02'), [4, '2027-02-01', '2027-02-28']); // commence un lundi, finit un dimanche
  assert.deepEqual(edges('2026-03'), [6, '2026-02-23', '2026-04-05']); // commence un dimanche
  assert.equal(new Set(monthGrid('2026-10').flat()).size, 35); // changement d'heure : aucun jour doublé
});

test('D5 en voyage à l’ouest de Greenwich, un jour garde sa date et sa semaine', () => {
  process.env.TZ = 'America/New_York';
  assert.equal(dayLong('2026-12-01', '2026-12-24'), 'mardi 1er décembre');
  assert.equal(weekOf('2026-12-21')[0], '2026-12-21');
  assert.equal(addDays('2026-11-01', 1), '2026-11-02'); // l'heure change là-bas ce jour-là
  assert.equal(dayOf(new Date('2026-12-25T03:00:00Z')), '2026-12-24');
});

test('J10 le passé n’a pas de limite', () => {
  assert.deepEqual([weekOf('1969-12-31')[0], weekOf('1969-12-31')[6]], ['1969-12-29', '1970-01-04']);
});

test('partie 16 un jour s’écrit « mardi 22 décembre », avec l’année si elle change', () => {
  assert.equal(dayLong('2026-12-22', '2026-12-24'), 'mardi 22 décembre');
  assert.equal(dayLong('2026-12-01', '2026-12-24'), 'mardi 1er décembre');
  assert.equal(dayLong('2026-08-15', '2026-12-24'), 'samedi 15 août');
  assert.equal(dayLong('2027-01-01', '2026-12-31'), 'vendredi 1er janvier 2027');
  assert.equal(dayLong('2025-12-31', '2026-01-01'), 'mercredi 31 décembre 2025');
});

test('J10 le titre dit « Aujourd’hui », « Hier », « Demain », sinon le jour', () => {
  assert.equal(dayTitle('2026-12-24', '2026-12-24'), "Aujourd'hui");
  assert.equal(dayTitle('2026-12-23', '2026-12-24'), 'Hier');
  assert.equal(dayTitle('2026-12-25', '2026-12-24'), 'Demain');
  assert.equal(dayTitle('2026-12-22', '2026-12-24'), 'mardi 22 décembre');
  assert.equal(dayTitle('2026-12-31', '2027-01-01'), 'Hier');
});
