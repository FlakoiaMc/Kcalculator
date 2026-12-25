import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampBox, layoutLabels, touchable, type Box, type Frame, type Label, type Size } from './frames.ts';

const box = (x1: number, y1: number, x2: number, y2: number): Box => ({ x1, y1, x2, y2 });
/** La photo telle qu'elle s'affiche au-dessus de la liste, sur un écran de 390 points. */
const PHOTO: Size = { width: 390, height: 618 };
const FULL: Size = { width: 112, height: 130 };
const frame = (place: Box, name = 72): Frame => ({ box: place, full: FULL, name: { width: name, height: 30 } });

/** Le rectangle qu'occupe une étiquette ; null sans place. */
const rectOf = ({ full, at }: Label, { full: whole, name }: Frame): Box | null => {
  const { width, height } = full ? whole : name;
  return at && box(at.x, at.y, at.x + width, at.y + height);
};
const overlaps = (a: Box, b: Box) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
/** À un cheveu près : posée contre un cadre, une étiquette en est à 6e-14 point. */
const HAIR = 1e-9;
const touches = (a: Box, b: Box) => a.x1 <= b.x2 + HAIR && b.x1 <= a.x2 + HAIR && a.y1 <= b.y2 + HAIR && b.y1 <= a.y2 + HAIR;
const area = ({ x1, y1, x2, y2 }: Box) => (x2 - x1) * (y2 - y1);

/** Ce qui doit tenir pour toute photo ; rend le nombre d'étiquettes placées. */
function check(frames: readonly Frame[], image: Size): number {
  const labels = layoutLabels(frames, image);
  assert.equal(labels.length, frames.length, 'une réponse par cadre, dans leur ordre');
  const rects = labels.map((label, i) => rectOf(label, frames[i]!));
  for (const [i, rect] of rects.entries()) {
    if (!rect) continue;
    assert.ok(rect.x1 >= 0 && rect.y1 >= 0 && rect.x2 <= image.width && rect.y2 <= image.height, `l'étiquette ${i} sort de l'image`);
    assert.ok(touches(rect, frames[i]!.box), `l'étiquette ${i} est loin de son cadre`);
    for (const [j, other] of rects.entries()) assert.ok(j <= i || !other || !overlaps(rect, other), `${i} et ${j} se chevauchent`);
  }
  return rects.filter(Boolean).length;
}

test('I20 un cadre se borne à l’image', () => {
  assert.deepEqual(clampBox(box(10, 20, 300, 400), 800, 600), box(10, 20, 300, 400));
  assert.deepEqual(clampBox(box(-15, -1, 900, 650), 800, 600), box(0, 0, 800, 600));
});

test('I20 un cadre vide, retourné ou hors de l’image s’ignore', () => {
  for (const bad of [
    box(10, 20, 10, 400), box(10, 20, 300, 20), // vide
    box(300, 20, 10, 400), box(10, 400, 300, 20), // retourné
    box(810, 20, 900, 400), box(-90, 20, -10, 400), box(10, 600, 300, 700), // dehors, ou contre le bord
    box(NaN, 20, 300, 400),
  ])
    assert.equal(clampBox(bad, 800, 600), null, JSON.stringify(bad));
});

test('F3 les quatre plus grands cadres ont une étiquette complète, les autres leur nom, dans l’ordre reçu', () => {
  const sizes = [40, 90, 60, 100, 50, 80];
  const frames = sizes.map((side, i) => frame(box((i % 3) * 130, i < 3 ? 0 : 320, (i % 3) * 130 + side, (i < 3 ? 0 : 320) + side)));
  assert.deepEqual(layoutLabels(frames, PHOTO).map(({ full }) => full), [false, true, true, true, false, true]);
  const twins = Array.from({ length: 5 }, (_, i) => frame(box(i * 70, 0, i * 70 + 60, 60)));
  assert.deepEqual(layoutLabels(twins, PHOTO).map(({ full }) => full), [true, true, true, true, false], 'à taille égale, le premier vu');
  assert.deepEqual(layoutLabels([], PHOTO), []);
});

test('F3 sur la photo de la maquette, l’étiquette se pose sous son cadre, et le nom au milieu du sien', () => {
  const [peppers, cabbage, spinach, oranges, lettuce] = [
    frame(box(14, 9, 222, 91)), frame(box(183, 5, 332, 80)), frame(box(5, 254, 161, 435)), frame(box(188, 519, 288, 618)),
    frame(box(165, 330, 235, 370), 60),
  ];
  const frames = [peppers!, cabbage!, spinach!, oranges!, lettuce!];
  const at = layoutLabels(frames, PHOTO).map((label) => label.at);
  assert.equal(at[0]!.y, 91);
  assert.equal(at[1]!.y, 80);
  assert.equal(at[2]!.y, 435);
  assert.ok(at[3]!.y + FULL.height <= 519, 'rien ne tient sous les oranges : au-dessus');
  assert.deepEqual(at[4], { x: 170, y: 335 });
  assert.equal(check(frames, PHOTO), 5);
});

test('F3 celle qui a le moins de places se sert d’abord : le chou rouge, coincé en haut, garde la sienne', () => {
  // Les mêmes, avec une grande laitue juste dessous : servie la première, elle prendrait la seule place du chou.
  const [cabbage, lettuce] = [frame(box(183, 5, 332, 80)), frame(box(161, 235, 330, 440))];
  const frames = [
    frame(box(14, 9, 222, 91)), cabbage, frame(box(5, 254, 161, 435)), frame(box(188, 519, 288, 618)),
    frame(box(318, 0, 390, 60)), lettuce, frame(box(25, 596, 90, 618)),
  ];
  assert.equal(check(frames, PHOTO), 7);
  assert.equal(layoutLabels(frames, PHOTO)[1]!.at!.y, 80);
});

test('F3 une étiquette cache le moins de nourriture possible', () => {
  // Un aliment juste dessous : elle passe au-dessus.
  const [main, below] = [frame(box(100, 250, 260, 330)), frame(box(90, 335, 270, 480))];
  assert.equal(layoutLabels([main, below], PHOTO)[0]!.at!.y, 250 - FULL.height);
});

test('F3 une étiquette glisse le long de son cadre plutôt que de sortir de l’image', () => {
  assert.deepEqual(layoutLabels([frame(box(0, 0, 40, 60))], PHOTO)[0]!.at, { x: 0, y: 60 });
  assert.deepEqual(layoutLabels([frame(box(350, 0, 390, 60))], PHOTO)[0]!.at, { x: 390 - FULL.width, y: 60 });
});

test('F3 une étiquette qui n’a pas de place est rendue sans place', () => {
  const same = Array.from({ length: 30 }, () => frame(box(150, 250, 190, 290)));
  const placed = check(same, PHOTO);
  assert.ok(placed >= 4 && placed < 30, `${placed} placées autour du même cadre`);
  assert.deepEqual(layoutLabels([frame(box(0, 0, 50, 50))], { width: 100, height: 100 }), [{ full: true, at: null }], 'plus grande que l’image');
});

/** Trente aliments serrés, toujours les mêmes pour une graine : positions, tailles et longueurs de noms. */
function crowd(seed: number): Frame[] {
  let state = seed;
  const next = (from: number, to: number) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
    return from + (((state >>> 8) % 1000) / 1000) * (to - from);
  };
  return Array.from({ length: 30 }, () => {
    const [x, y, width, height] = [next(-10, 370), next(-10, 600), next(18, 150), next(18, 150)];
    return frame(clampBox(box(x, y, x + width, y + height), PHOTO.width, PHOTO.height)!, next(44, 130));
  });
}

test('F3 trente aliments serrés : aucune étiquette sur une autre, aucune hors de l’image, cent photos de suite', () => {
  let [placed, large] = [0, 0];
  for (let seed = 1; seed <= 100; seed++) {
    const frames = crowd(seed);
    placed += check(frames, PHOTO);
    const labels = layoutLabels(frames, PHOTO);
    const largest = frames.toSorted((a, b) => area(b.box) - area(a.box)).slice(0, 4);
    assert.deepEqual(new Set(frames.filter((_, i) => labels[i]!.full)), new Set(largest));
    large += largest.filter((big) => labels[frames.indexOf(big)]!.at).length;
  }
  // Rien n'oblige à toutes les placer, mais une photo presque nue ne servirait à rien.
  assert.ok(placed / 100 >= 24.5, `${placed / 100} étiquettes sur 30 en moyenne`);
  assert.ok(large / 100 >= 3.85, `${large / 100} grandes étiquettes sur 4 en moyenne`);
});

test('F3 une étiquette ne passe pas sous un bouton posé sur la photo', () => {
  const corner = frame(box(0, 0, 200, 90));
  const button = box(16, 50, 60, 94);
  assert.deepEqual(layoutLabels([corner], PHOTO)[0]!.at, { x: 44, y: 90 });
  assert.deepEqual(layoutLabels([corner], PHOTO, [button])[0]!.at, { x: 66, y: 90 });
  assert.deepEqual(layoutLabels([corner], PHOTO, [box(0, 0, 390, 618)]), [{ full: true, at: null }]);
});

test('F3 un petit cadre se touche : 44 points au moins, au même endroit, sans sortir de la photo', () => {
  assert.deepEqual(touchable(box(100, 100, 200, 180), PHOTO), box(100, 100, 200, 180));
  assert.deepEqual(touchable(box(100, 100, 110, 180), PHOTO), box(83, 100, 127, 180));
  assert.deepEqual(touchable(box(0, 610, 10, 618), PHOTO), box(0, 574, 44, 618));
  assert.deepEqual(touchable(box(380, 0, 390, 10), PHOTO), box(346, 0, 390, 44));
});
