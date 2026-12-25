import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ACTIVITIES, DAY_LINES, GOALS } from './activities.ts';
import { ageOn, atFloor, BODY_LIMITS, estimate, missing, type Body, type EstimateInput, type Week } from './estimate.ts';
import { monthsOn, nursingKcal, type Nursing } from './nursing.ts';

const golden = JSON.parse(
  readFileSync(new URL('../../doc/specs/reference/moteur/golden.json', import.meta.url), 'utf8'),
);
const TODAY = '2026-12-24';
/** Les MET d'origine : ceux des dix cas (S8). */
const V1 = ACTIVITIES.map((a) => ({ ...a, met: golden.tables.activites.find((g: any) => g.id === a.id).met as number | null }));
const MAN: Body = { sex: 'male', birth: '1996-12-24', height: 180, body_fat: null, formula: 'mifflin' };
const WEEK: Week = { hours: Object.fromEntries(DAY_LINES.map((l) => [l.id, l.hours])), mets: {}, sports: [] };
const CUT: EstimateInput = {
  ...{ body: MAN, kg: 80, today: TODAY, week: WEEK, goal: 'cut' },
  ...{ proteinPerKg: 2.4, fatPerKg: 0.9 },
};

/** Un cas de golden.json, dans nos mots. Les loisirs qu'il porte sont ignorés : ils se déduisent. */
function inputOf(e: any): EstimateInput {
  const lines = e.journee.filter((l: any) => l.id !== 'leisure');
  return {
    body: {
      sex: e.sexe === 'homme' ? 'male' : 'female',
      birth: e.age === undefined ? null : `${2026 - e.age}-06-15`,
      height: e.taille ?? null,
      body_fat: e.masseGrasse ?? null,
      formula: e.formule,
    },
    week: {
      hours: Object.fromEntries(lines.map((l: any) => [l.id, l.heures])),
      mets: Object.fromEntries(
        lines.filter((l: any) => l.met !== DAY_LINES.find((d) => d.id === l.id)!.met).map((l: any) => [l.id, l.met]),
      ),
      sports: e.sports.map((s: any) => ({ id: s.id, hours: s.heuresParSemaine, pace: s.allureMinParKm })),
    },
    ...{ kg: e.poids, today: TODAY, goal: e.objectif },
    ...{ proteinPerKg: e.proteinesParKg, fatPerKg: e.lipidesParKg },
  };
}
const caseInput = (id: number) => inputOf(golden.cas.find((c: any) => c.id === id).entrees);

for (const { id, nom, entrees, corrige } of golden.cas) {
  test(`C13 cas ${id} de golden.json : ${nom}`, () => {
    const input = inputOf(entrees);
    assert.deepEqual(missing(input.body, input.kg, TODAY), []);
    const result = estimate(input, V1);
    const { cible: kcal, P: protein, G: carbs, L: fat, pourcents, alertes } = corrige;
    assert.deepEqual(result.target, { kcal, protein, carbs, fat });
    assert.deepEqual(result.percents, { protein: pourcents.P, carbs: pourcents.G, fat: pourcents.L });
    const near = { bmr: corrige.bmr, leisure: corrige.loisirs, nap: corrige.nap, dej: corrige.dej };
    for (const [key, value] of Object.entries(near)) {
      assert.ok(Math.abs(result[key as keyof typeof near] - value) <= 1e-6, key);
    }
    const alert = (code: string) => alertes.find((a: any) => a.code === code);
    assert.equal(result.excess, alert('macros_depassent_cible')?.kcal ?? 0);
    assert.equal(result.belowBmr, !!alert('cible_sous_metabolisme'));
    assert.equal(result.tooManyHours, corrige.heuresEnTrop);
  });
}

test('C19 profil fictif, objectif Sèche : 1 780 × 1,377 = 2 451, puis 1 961 kcal', () => {
  const { target, bmr, nap, dej } = estimate(CUT);
  assert.deepEqual([bmr, nap.toFixed(3), Math.round(dej)], [1780, '1.377', 2451]);
  assert.deepEqual(target, { kcal: 1961, protein: 192, carbs: 136, fat: 72 });
});

test('C13 la cible contient toujours le sport de la semaine type', () => {
  const week = { ...WEEK, sports: [{ id: 'run', hours: 3, pace: 6 }] };
  assert.equal(estimate({ ...CUT, week }).target.kcal, golden.modesSport.lisse.cible);
});

test('C16 au-delà de 24 h, les loisirs tombent à zéro et le trop se compte', () => {
  const week = { ...WEEK, hours: { ...WEEK.hours, work: 10 }, sports: [{ id: 'tennis', hours: 10.5 }] };
  const { leisure, tooManyHours } = estimate({ ...CUT, week });
  assert.deepEqual([leisure, tooManyHours], [0, 0.5]);
});

test('C17 cas 7 : 1 657 calculés, 1 718 proposés, mêmes protéines et lipides', () => {
  const input = caseInput(7);
  const floor = atFloor(input, estimate(input));
  assert.deepEqual(floor.target, { kcal: 1718, protein: 204, carbs: 52, fat: 77 });
  assert.deepEqual([floor.belowBmr, floor.excess], [false, 0]);
  const { protein, carbs, fat } = floor.percents;
  assert.equal(protein + carbs + fat, 100);
});

test('C17 au plancher, protéines et lipides peuvent encore dépasser : le trop se recompte', () => {
  const input = { ...caseInput(7), proteinPerKg: 3.2, fatPerKg: 1.8 };
  const floor = atFloor(input, estimate(input));
  assert.deepEqual(floor.target, { kcal: 1718, protein: 272, carbs: 0, fat: 153 });
  assert.equal(floor.excess, 4 * 272 + 9 * 153 - 1718);
});

test('C10 l’âge change le jour de l’anniversaire', () => {
  assert.deepEqual(['2026-12-23', '2026-12-24', '2027-01-01'].map((day) => ageOn('1996-12-24', day)), [29, 30, 30]);
  assert.deepEqual(['2027-02-28', '2027-03-01'].map((day) => ageOn('2000-02-29', day)), [26, 27]);
});

test('C10 ce qui manque se dit dans l’ordre de l’écran', () => {
  const empty: Body = { sex: null, birth: null, height: null, body_fat: null, formula: 'mifflin' };
  assert.deepEqual(missing(empty, null, TODAY), ['sexe', 'date de naissance', 'taille', 'poids']);
  assert.deepEqual(missing({ ...MAN, height: null }, null, TODAY), ['taille', 'poids']);
  assert.deepEqual(missing(MAN, 80, TODAY), []);
});

test('C10 Katch-McArdle demande une masse grasse ; Mifflin s’en passe', () => {
  assert.deepEqual(missing({ ...MAN, formula: 'katch' }, 80, TODAY), ['masse grasse']);
  assert.deepEqual(missing({ ...MAN, formula: 'katch', body_fat: 14 }, 80, TODAY), []);
  assert.deepEqual(missing({ ...MAN, body_fat: 70 }, 80, TODAY), []);
});

test('C10 bornes : 30 à 300 kg, 120 à 230 cm, 15 à 100 ans, 3 à 60 % ; au-delà, la valeur manque', () => {
  const lacks = (change: Partial<Body>, kg = 80) => missing({ ...MAN, ...change }, kg, TODAY).length;
  assert.deepEqual([29.9, 30, 300, 300.1].map((kg) => lacks({}, kg)), [1, 0, 0, 1]);
  assert.deepEqual([119, 120, 230, 231].map((height) => lacks({ height })), [1, 0, 0, 1]);
  const births = ['2011-12-25', '2011-12-24', '1925-12-25', '1925-12-24', '2030-01-01'];
  assert.deepEqual(births.map((birth) => lacks({ birth })), [1, 0, 0, 1, 1]);
  assert.deepEqual([2, 3, 60, 61].map((body_fat) => lacks({ formula: 'katch', body_fat })), [1, 0, 0, 1]);
});

test('C14 protéines de 1,4 à 3,2 g/kg, lipides de 0,8 à 1,8 : chaque objectif s’y tient', () => {
  const { proteinPerKg, fatPerKg } = BODY_LIMITS;
  assert.deepEqual([proteinPerKg, fatPerKg], [{ min: 1.4, max: 3.2 }, { min: 0.8, max: 1.8 }]);
  for (const goal of GOALS) {
    assert.ok(goal.proteinPerKg >= proteinPerKg.min && goal.proteinPerKg <= proteinPerKg.max);
    assert.ok(goal.fatPerKg >= fatPerKg.min && goal.fatPerKg <= fatPerKg.max);
  }
});

/** Le profil fictif de la partie 11, au féminin : 65 kg, 168 cm, 32 ans, sans sport. */
const WOMAN: Body = { sex: 'female', birth: '1994-12-24', height: 168, body_fat: null, formula: 'mifflin' };
const born = (birth: string | null, mixed = false): Nursing => ({ birth, mixed });
const mother = (nursing: Nursing | null, goal: EstimateInput['goal'] = 'maintenance') =>
  estimate({ ...CUT, body: { ...WOMAN, nursing }, kg: 65, goal, proteinPerKg: 1.8, fatPerKg: 1 });

test('C25 l’âge d’un enfant se compte en mois révolus, au jour près', () => {
  assert.deepEqual(['2026-12-24', '2026-11-25', '2026-11-24', '2025-12-24', '2027-01-02'].map((birth) => monthsOn(birth, TODAY)), [0, 0, 1, 12, -1]);
});

test('C25 allaiter demande de 440 à 580 kcal par jour jusqu’à six mois, puis 460 ; avec du lait infantile, la moitié', () => {
  const births = ['2026-12-20', '2026-11-20', '2026-10-20', '2026-09-20', '2026-08-20', '2026-07-20', '2026-06-20', '2025-06-20'];
  assert.deepEqual(births.map((birth) => nursingKcal(born(birth), TODAY)), [440, 470, 490, 510, 530, 580, 460, 460]);
  assert.equal(nursingKcal(born('2026-10-20', true), TODAY), 245);
  assert.deepEqual([null, '2027-01-02', '2016-10-20'].map((birth) => nursingKcal(born(birth), TODAY)), [null, null, null]);
});

test('C25 le lait s’ajoute à la dépense ; l’écart de l’objectif ne porte pas sur lui, et le plancher le contient', () => {
  const [plain, nursing] = [mother(null), mother(born('2026-10-20'))];
  assert.equal(plain.target.kcal, 1899);
  assert.deepEqual([nursing.target.kcal, nursing.milk], [1899 + 490, 490]);
  assert.ok(Math.abs(nursing.dej - plain.dej - 490) < 1e-9);
  assert.equal(nursing.bmr, plain.bmr); // « Au repos » ne change pas ; ce qu'elle dépense au repos, si
  assert.ok(Math.abs(nursing.rest - plain.bmr - 490) < 1e-9);
  assert.equal(mother(born('2026-10-20'), 'cut').target.kcal, mother(null, 'cut').target.kcal + 490);
  const low = mother(born('2026-10-20'), 'cut-aggressive');
  assert.equal(low.belowBmr, mother(null, 'cut-aggressive').belowBmr);
  assert.equal(atFloor(CUT, low).target.kcal, Math.ceil(plain.bmr) + 490);
});

test('C25 C10 la naissance de l’enfant manque si elle allaite ; un homme n’est pas concerné', () => {
  assert.deepEqual(missing({ ...WOMAN, nursing: born(null) }, 65, TODAY), ["naissance de l'enfant"]);
  assert.deepEqual(missing({ ...WOMAN, nursing: born('2016-10-20') }, 65, TODAY), ["naissance de l'enfant"]);
  assert.deepEqual(missing({ ...WOMAN, nursing: born('2026-10-20') }, 65, TODAY), []);
  const man: Body = { ...MAN, nursing: born(null) }; // coché, puis « Homme » choisi
  assert.deepEqual([missing(man, 80, TODAY), estimate({ ...CUT, body: man }).milk], [[], 0]);
});
