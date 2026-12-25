/** Les cadres que Claude pose sur la photo du frigo (I20), et la place de leurs étiquettes (F3). */

/** Un rectangle : coin haut gauche, coin bas droit. */
export interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Le cadre, borné à l'image ; null s'il est vide, retourné ou hors d'elle. L'aliment reste dans la liste (I20). */
export function clampBox({ x1, y1, x2, y2 }: Box, width: number, height: number): Box | null {
  const box = { x1: Math.max(0, x1), y1: Math.max(0, y1), x2: Math.min(width, x2), y2: Math.min(height, y2) };
  return box.x1 < box.x2 && box.y1 < box.y2 ? box : null;
}

/** Le cadre à toucher : 44 points de côté au moins, autour du même centre et sans sortir de l'image. */
export function touchable({ x1, y1, x2, y2 }: Box, { width, height }: Size, least = 44): Box {
  const grow = (from: number, to: number, limit: number): [number, number] => {
    const length = Math.min(limit, Math.max(least, to - from));
    const start = Math.max(0, Math.min((from + to - length) / 2, limit - length));
    return [start, start + length];
  };
  const [[left, right], [top, bottom]] = [grow(x1, x2, width), grow(y1, y2, height)];
  return { x1: left, y1: top, x2: right, y2: bottom };
}

/** Un cadre dans l'image, et ses deux étiquettes possibles, mesurées par l'écran, marge comprise. */
export interface Frame {
  box: Box;
  /** Image, nom et calories. */
  full: Size;
  name: Size;
}

export interface Label {
  full: boolean;
  /** Son coin haut gauche ; null : pas de place, l'aliment n'est que dans la liste. */
  at: { x: number; y: number } | null;
}

const MOST_FULL = 4;

/** Où une étiquette glisse le long d'un côté : au milieu, vers les bouts, puis à moitié dehors. Jamais hors de l'image. */
function slide(from: number, to: number, length: number, limit: number): number[] {
  const along = [0.5, 0.25, 0.75, 0, 1].map((part) => from + part * (to - from - length));
  return [...along, from - length / 2, to - length / 2].map((at) => Math.floor(Math.max(0, Math.min(at, limit - length))));
}

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) * Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));

/** Les places d'une étiquette, contre son cadre et dans l'image. La première est celle qui cache le moins de cadres. */
function spotsOf(frame: Frame, full: boolean, frames: readonly Frame[], image: Size, taken: readonly Box[]): Box[] {
  const { box } = frame;
  const { width, height } = full ? frame.full : frame.name;
  const xs = slide(box.x1, box.x2, width, image.width);
  const ys = slide(box.y1, box.y2, height, image.height);
  const at = (x: number, y: number): Box => ({ x1: x, y1: y, x2: x + width, y2: y + height });
  const beside = [
    ...[box.y2, box.y1 - height].flatMap((y) => xs.map((x) => at(x, y))),
    ...[box.x2, box.x1 - width].flatMap((x) => ys.map((y) => at(x, y))),
  ];
  const inside = ys.flatMap((y) => xs.map((x) => at(x, y)));
  const hidden = (spot: Box) => frames.reduce((sum, other) => sum + (other === frame && !full ? 0 : overlap(spot, other.box)), 0);
  // Complète, elle cacherait ce qu'elle nomme : plutôt à côté. Un nom seul est petit, et se lit mieux dedans.
  return (full ? [...beside, ...inside] : [...inside, ...beside])
    .filter(({ x1, y1, x2, y2 }) => x1 >= 0 && y1 >= 0 && x2 <= image.width && y2 <= image.height)
    .filter((spot) => taken.every((box) => !overlap(spot, box)))
    .map((spot) => ({ spot, cost: hidden(spot) }))
    .sort((a, b) => a.cost - b.cost)
    .map(({ spot }) => spot);
}

/**
 * Une étiquette par cadre, dans leur ordre (F3) : complète pour les quatre plus grands, le nom seul pour les autres.
 * Aucune n'en recouvre une autre ni ne sort de l'image. Les complètes se placent d'abord, et à chaque pas celle à qui il reste
 * le moins de places : servie la dernière, elle n'en aurait plus. `taken` : les boutons posés sur la photo, qu'aucune ne recouvre.
 */
export function layoutLabels(frames: readonly Frame[], image: Size, taken: readonly Box[] = []): Label[] {
  const area = ({ box }: Frame) => (box.x2 - box.x1) * (box.y2 - box.y1);
  const largest = frames.toSorted((a, b) => area(b) - area(a)).slice(0, MOST_FULL);
  let waiting = frames.map((frame) => {
    const label: Label = { full: largest.includes(frame), at: null };
    return { label, spots: spotsOf(frame, label.full, frames, image, taken) };
  });
  const labels = waiting.map(({ label }) => label);
  while (waiting.length) {
    waiting.sort((a, b) => Number(b.label.full) - Number(a.label.full) || a.spots.length - b.spots.length);
    const [next, ...others] = waiting;
    const spot = next!.spots[0];
    if (spot) next!.label.at = { x: spot.x1, y: spot.y1 };
    waiting = others.map(({ label, spots }) => ({ label, spots: spots.filter((other) => !spot || !overlap(other, spot)) }));
  }
  return labels;
}
