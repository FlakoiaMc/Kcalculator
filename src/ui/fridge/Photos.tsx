import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { fmt, plural } from '../../core/format.ts';
import { clampBox, layoutLabels, touchable, type Box } from '../../core/frames.ts';
import { round } from '../../core/numbers.ts';
import type { FridgePhoto, ScanView } from '../../db/stock.ts';
import type { RecipeTables } from '../../recipes/tables.ts';
import { cx, Icon, pastelStyle, type Pastel } from '../kit/index.ts';
import { usePhoto } from '../photo/usePhoto.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { perText, type Shown } from './actions.ts';
import styles from './Fridge.module.css';
import { pictured } from './picture.ts';

interface PhotosProps {
  scan: ScanView;
  tables: RecipeTables | null;
  /** Le rang de la photo à l'écran. */
  page: number;
  onPage: (page: number) => void;
  onOpen: (food: Shown) => void;
}

/** Les photos du frigo, qu'on balaie, chacune en entier et avec ses cadres (F3). */
export function Photos({ scan: { photos, seen }, tables, page, onPage, onOpen }: PhotosProps) {
  const stage = useRef<HTMLDivElement>(null);
  const count = useRef(photos.length);
  const go = (to: number) => stage.current!.scrollTo({ left: to * stage.current!.clientWidth });
  // Une photo de plus : c'est elle qu'on regarde.
  useLayoutEffect(() => {
    if (photos.length > count.current) go(photos.length - 1);
    count.current = photos.length;
  }, [photos.length]);
  // Un nouveau scan n'en a plus qu'une.
  useEffect(() => {
    if (page >= photos.length) onPage(photos.length - 1);
  }, [page, photos.length]);
  const next = (page + 1) % photos.length;
  return (
    <>
      <div
        ref={stage}
        className={styles.stage}
        data-stage
        onScroll={({ currentTarget: { scrollLeft, clientWidth } }) => onPage(Math.round(scrollLeft / clientWidth))}
      >
        {photos.map((photo, i) => (
          <Photo
            key={photo.file}
            photo={photo}
            title={photos.length > 1 ? `Photo ${i + 1} sur ${photos.length}` : 'Photo du frigo'}
            foods={seen.flatMap((one, rank) => (one.photo === i ? [{ ...one, rank }] : []))}
            tables={tables}
            onOpen={onOpen}
          />
        ))}
      </div>
      {photos.length > 1 && (
        <button type="button" className={styles.dots} data-over aria-label={`Photo suivante : ${next + 1} sur ${photos.length}`} onClick={() => go(next)}>
          {photos.map(({ file }, i) => (
            <span key={file} className={cx(styles.dot, i === page && styles.on)} />
          ))}
        </button>
      )}
    </>
  );
}

type Food = ScanView['seen'][number] & { rank: number };
interface PhotoProps {
  photo: FridgePhoto;
  title: string;
  foods: readonly Food[];
  tables: RecipeTables | null;
  onOpen: (food: Shown) => void;
}

function Photo({ photo: { file, width, height, state }, title, foods, tables, onOpen }: PhotoProps) {
  const url = usePhoto(file);
  const reading = state === 'waiting' || state === 'running';
  return (
    <div className={cx(styles.photo, reading && styles.reading)} style={{ aspectRatio: `${width} / ${height}` }} role="group" aria-label={title}>
      {url && <img src={url} alt="" decoding="async" />}
      {url === null && <Icon name="fridge" size={72} />}
      {url && <Frames scale={width} foods={foods} tables={tables} onOpen={onOpen} />}
    </div>
  );
}

/** Le panneau recouvre le bas de la photo de son arrondi : rien ne s'y pose. */
const HIDDEN = 34;
/** Autour des boutons posés sur la photo. */
const MARGIN = 4;
/** Les quatre grandes étiquettes, un peu de travers comme sur la maquette. Leur pastel ne veut rien dire (E3). */
const FULL: readonly { tone: Pastel; turn: number }[] = [
  { tone: 'rose', turn: -5 },
  { tone: 'lavender', turn: 4 },
  { tone: 'sage', turn: 4 },
  { tone: 'peach', turn: -4 },
];

interface Placed {
  /** Ce qui a été mesuré : d'autres aliments, et tout est à refaire. */
  shape: string;
  boxes: Box[];
  /** Le centre de chaque étiquette ; null : pas de place, l'aliment n'est que dans la liste. */
  labels: { full: boolean; x: number; y: number }[];
}

/** Un cadre par aliment, le plus grand d'abord : un petit posé dessus reste à toucher. `scale` : la largeur de la photo vue par Claude (I20). */
function Frames({ scale, foods, tables, onOpen }: { scale: number; foods: readonly Food[]; tables: RecipeTables | null; onOpen: (food: Shown) => void }) {
  const area = ({ box }: Food) => (box ? (box.x2 - box.x1) * (box.y2 - box.y1) : 0);
  const framed = foods.filter(({ box }) => box).sort((a, b) => area(b) - area(a));
  const shape = JSON.stringify(framed.map(({ name, kcal, basis, box }) => [name, kcal, basis, box]));
  const place = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState<Placed>();

  useLayoutEffect(() => {
    const element = place.current!;
    const copies = [...element.querySelectorAll('[data-copy]')];
    const layout = () => {
      const { width, height } = element.getBoundingClientRect();
      if (!width) return;
      const ratio = width / scale;
      const boxes = framed.map(({ box }) => ({ x1: box!.x1 * ratio, y1: box!.y1 * ratio, x2: box!.x2 * ratio, y2: box!.y2 * ratio }));
      const image = { width, height: Math.max(0, height - HIDDEN) };
      const sizes = copies.map((copy) => copy.getBoundingClientRect());
      const stage = element.closest('[data-stage]')!.getBoundingClientRect();
      const taken = [...element.closest('section')!.querySelectorAll('[data-over]')].map((over): Box => {
        const { left, top, right, bottom } = over.getBoundingClientRect();
        return { x1: left - stage.left - MARGIN, y1: top - stage.top - MARGIN, x2: right - stage.left + MARGIN, y2: bottom - stage.top + MARGIN };
      });
      // Un cadre tout en bas, sous l'arrondi du panneau, reste sans étiquette.
      const shown = boxes.flatMap((box, i) => {
        const inside = clampBox(box, image.width, image.height);
        return inside ? [{ i, box: inside, full: sizes[2 * i]!, name: sizes[2 * i + 1]! }] : [];
      });
      const labels: Placed['labels'] = framed.map(() => ({ full: false, x: -1, y: -1 }));
      layoutLabels(shown, image, taken).forEach(({ full, at }, n) => {
        const { i, ...its } = shown[n]!;
        const size = full ? its.full : its.name;
        if (at) labels[i] = { full, x: at.x + size.width / 2, y: at.y + size.height / 2 };
      });
      setPlaced({ shape, boxes: boxes.map((box) => touchable(box, { width, height })), labels });
    };
    // La largeur de l'écran ou la taille du texte change : tout se remesure.
    const watcher = new ResizeObserver(layout);
    for (const one of [element, ...copies]) watcher.observe(one);
    return () => watcher.disconnect();
  }, [shape, scale]);

  const ready = placed?.shape === shape ? placed : undefined;
  return (
    <div ref={place} className={styles.frames}>
      <div className={styles.copies} aria-hidden="true">
        {framed.map((food, i) => [
          <FullLabel key={`full ${food.rank}`} food={food} look={FULL[i % 4]!} copy />,
          <NameLabel key={`name ${food.rank}`} food={food} copy />,
        ])}
      </div>
      {ready &&
        framed.map((food, i) => {
          const { x1, y1, x2, y2 } = ready.boxes[i]!;
          return (
            <button
              key={food.rank}
              type="button"
              className={styles.frame}
              style={{ left: x1, top: y1, width: x2 - x1, height: y2 - y1 }}
              aria-label={spokenFood(food)}
              onClick={() => onOpen(food)}
            />
          );
        })}
      {ready &&
        framed.map((food, i) => {
          const { full, x, y } = ready.labels[i]!;
          return (
            x >= 0 && (
              // Muette pour VoiceOver : son cadre dit la même chose.
              <span key={food.rank} className={styles.place} data-label style={{ left: x, top: y }} aria-hidden="true" onClick={() => onOpen(food)}>
                {full ? <FullLabel food={food} look={FULL[i % 4]!} tables={tables} /> : <NameLabel food={food} />}
              </span>
            )
          );
        })}
    </div>
  );
}

/** Image, nom, calories (F3). `copy` : la même, cachée, pour la mesurer. */
function FullLabel({ food, look: { tone, turn }, tables = null, copy }: { food: Food; look: (typeof FULL)[number]; tables?: RecipeTables | null; copy?: boolean }) {
  return (
    <span className={styles.full} style={{ ...pastelStyle(tone), '--turn': `${turn}deg` } as CSSProperties} data-copy={copy}>
      {copy ? <span className={styles.gap} /> : <FoodPicture food={pictured(tables, food)} size={38} />}
      <b>{food.name}</b>
      <span className={styles.kcal}>
        <b>{food.kcal === null ? '?' : fmt(food.kcal)}</b> kcal
      </span>
      <small>{perText(food)}</small>
    </span>
  );
}

const NameLabel = ({ food, copy }: { food: Food; copy?: boolean }) => (
  <span className={styles.small} data-copy={copy}>
    {food.name}
  </span>
);

const UNITS = { g: '100 grammes', ml: '100 millilitres', piece: 'une pièce' };

/** Ce que VoiceOver lit d'un aliment du frigo : son nom, et ce que vaut sa fiche. */
export function spokenFood({ name, kcal, basis }: Pick<Shown, 'name' | 'kcal' | 'basis'>): string {
  return `${name}, ${kcal === null ? 'calories inconnues' : `${fmt(kcal)} ${plural(round(kcal), 'kilocalorie')} pour ${UNITS[basis ?? 'g']}`}`;
}
