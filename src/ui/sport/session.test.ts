import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIVITIES } from '../../core/activities.ts';
import { fromWorkout, sessionKcal, sportsShown, startSession, toWorkout } from './session.ts';

const BMR = 1780;
const activity = (id: string) => ACTIVITIES.find((a) => a.id === id)!;
/** Le métabolisme a changé depuis : ces 600 kcal figées ne se retrouvent plus avec celui d'aujourd'hui. */
const SAVED = { id: 7, day: '2026-12-24', time: '18:30', activity_id: 'run', name: 'Course à pied', minutes: 60, met: 10, net_kcal: 600 };

test('S6 60 minutes de course à 6:00 par km font 638 kcal nettes', () => {
  const run = startSession(activity('run'), undefined);
  assert.deepEqual([run.minutes, run.pace], [60, 6]);
  assert.equal(Math.round(sessionKcal(run, BMR)!), 638);
  const { activity_id, name, minutes, met } = toWorkout(run, BMR)!;
  assert.deepEqual([activity_id, name, minutes, met], ['run', 'Course à pied', 60, 10]);
});

test('S6 la durée est la dernière de cette activité', () => {
  assert.equal(startSession(activity('yoga'), 45).minutes, 45);
});

test('S6 sans corps renseigné ou au choix, les calories se tapent ; rien de tapé reste inconnu', () => {
  const yoga = startSession(activity('yoga'), undefined);
  assert.equal(sessionKcal(yoga, null), null);
  assert.equal(toWorkout(yoga, null), null);
  const typed = { ...yoga, typed: 120 };
  for (const bmr of [null, BMR])
    assert.deepEqual(toWorkout({ ...typed, byHand: true }, bmr), { activity_id: null, name: activity('yoga').label, minutes: 60, met: null, net_kcal: 120 });
  assert.equal(toWorkout({ ...yoga, byHand: true }, BMR), null);
});

test('S6 rouvrir une séance ne change pas ses calories figées ; une autre durée les suit', () => {
  const session = fromWorkout(SAVED);
  assert.equal(session.pace, 6);
  assert.equal(toWorkout(session, 2500)!.net_kcal, 600);
  assert.equal(toWorkout({ ...session, minutes: 30 }, 2500)!.net_kcal, 300);
  assert.equal(toWorkout({ ...session, minutes: 30 }, null)!.net_kcal, 300);
  assert.equal(Math.round(toWorkout({ ...session, pace: 5 }, BMR)!.net_kcal), Math.round((BMR / 24) * (11.7 - 1.4)));
});

test('S6 une séance tapée à la main se rouvre avec ses calories', () => {
  const session = fromWorkout({ ...SAVED, activity_id: null, name: 'Yoga doux (hatha)', met: null, net_kcal: 120 });
  assert.deepEqual([session.activity?.id, session.byHand, session.typed], ['yoga', true, 120]);
});

test('S6 les 61 activités, les dernières notées d’abord, même pendant une recherche', () => {
  const all = sportsShown('', ['yoga', 'run']);
  assert.equal(all.recent.length + all.others.length, 61);
  assert.deepEqual(all.recent.map(({ id }) => id), ['yoga', 'run']);
  const found = sportsShown('course', ['bike-racing']);
  assert.deepEqual([found.recent, found.others].map((list) => list.map(({ id }) => id)), [['bike-racing'], ['run']]);
});
