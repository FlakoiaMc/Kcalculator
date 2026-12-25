import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useScan, wakeFridge } from '../../ai/fridge.ts';
import { useHasKey } from '../../ai/key.ts';
import { plural } from '../../core/format.ts';
import { MOST_PHOTOS, retryPhoto, type FridgePhoto, type ScanView } from '../../db/stock.ts';
import { PhotoButton } from '../add/PhotoButton.tsx';
import { useOnline } from '../entry/online.ts';
import { openFood, openStock, takePhoto, type Shown } from '../fridge/actions.ts';
import styles from '../fridge/Fridge.module.css';
import { Photos } from '../fridge/Photos.tsx';
import { pictured } from '../fridge/picture.ts';
import { useCamera } from '../fridge/useCamera.tsx';
import { hide } from '../kit/hide.ts';
import { Button, Icon, IconButton } from '../kit/index.ts';
import { usePushed } from '../kit/Screen.tsx';
import { useLibrary } from '../library.ts';
import { write } from '../live.ts';
import { back, push, useNav } from '../nav.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';

const READING = 'Claude regarde ton frigo…';
const WAITING = 'En attente du réseau';
const BY_HAND = 'Sans Claude, compose ta liste.';

/** Le frigo photographié, un cadre par aliment reconnu (F1 à F3). */
export function FridgeScreen() {
  const screen = useRef<HTMLElement>(null);
  const { top } = usePushed(screen);
  const { scan } = useScan();
  const today = useNav((state) => state.today);
  const claude = [useHasKey(), useOnline()].every(Boolean);
  const [page, setPage] = useState(0);
  const more = scan?.day === today && scan.photos.length < MOST_PHOTOS;
  const [input, open] = useCamera((photo) => void takePhoto(photo, more ? 'more' : 'new'));

  // « Scanner mon frigo » ouvre l'appareil photo, tant qu'il n'y a rien d'autre à montrer (F1). Dans le geste qui amène l'écran, sinon iOS refuse.
  useLayoutEffect(() => {
    if (scan === null && claude) open();
  }, []);

  return (
    <section ref={screen} className={styles.screen} {...hide(!top)} aria-label="Mon frigo" tabIndex={-1}>
      <header className={styles.bar}>
        <span data-over>
          <IconButton label="Fermer" icon="close" tone="top" onPress={back} />
        </span>
        {scan && claude && (
          <span data-over>
            <IconButton label={more ? 'Ajouter une photo' : 'Reprendre une photo'} icon={more ? 'plus' : 'camera'} tone="top" onPress={open} />
          </span>
        )}
      </header>
      {input}
      {scan === null && <Start claude={claude} />}
      {scan && <Scan scan={scan} claude={claude} page={page} onPage={setPage} />}
    </section>
  );
}

/** Rien encore : photographier, ou composer sa liste. */
function Start({ claude }: { claude: boolean }) {
  const take = (photo: File) => void takePhoto(photo, 'new');
  return (
    <>
      <div className={styles.cover} data-decor>
        <Icon name="fridge" size={92} />
      </div>
      <Panel title={claude ? 'Scanner mon frigo' : BY_HAND} {...(claude && { text: "La porte, un bac, un placard : une photo chacun, quatre au plus." })}>
        {claude && (
          <>
            <PhotoButton camera tone="primary" icon="camera" wide allow={() => true} onPhoto={take}>
              Photographier
            </PhotoButton>
            <PhotoButton icon="gallery" wide allow={() => true} onPhoto={take}>
              Photothèque
            </PhotoButton>
          </>
        )}
        <AddByHand tone={claude ? 'quiet' : 'primary'} />
      </Panel>
    </>
  );
}

const AddByHand = ({ tone = 'secondary' }: { tone?: 'primary' | 'secondary' | 'quiet' }) => (
  <Button tone={tone} icon="plus" wide onPress={() => openStock({ place: 'fridge' })}>
    Ajouter un aliment
  </Button>
);

/** Où en est une photo, en peu de mots ; vide une fois lue. Un réseau sans débit se dit présent : la photo garde pourquoi elle attend. */
function progress({ state, message }: FridgePhoto, online: boolean): string {
  if (state === 'done') return '';
  if (state === 'failed') return message ?? '';
  return state === 'waiting' && (!online || message) ? WAITING : READING;
}

interface ScanProps {
  scan: ScanView;
  claude: boolean;
  page: number;
  onPage: (page: number) => void;
}

function Scan({ scan, claude, page, onPage }: ScanProps) {
  const { tables } = useLibrary();
  const online = useOnline();
  const here = scan.photos[page] ?? scan.photos[0]!;
  const foods = [...new Map(scan.seen.toReversed().map((food) => [food.key, food])).values()].reverse();
  const others = scan.photos.map((photo) => (photo.state === 'failed' ? '' : progress(photo, online)));
  const text = progress(here, online) || (others.find(Boolean) ?? '');
  const failed = here.state === 'failed';
  const some = foods.length > 0;
  const read = scan.photos.some(({ state }) => state === 'done');

  const fix = (food: Shown) => openStock({ place: 'fridge', fix: food });
  const again = () => void write((db) => retryPhoto(db, here.file)).then(() => wakeFridge());
  return (
    <>
      <Photos scan={scan} tables={tables} page={page} onPage={onPage} onOpen={(food) => openFood(food, () => fix(food))} />
      <Panel
        title={read ? `${foods.length} ${plural(foods.length, 'aliment')} ${plural(foods.length, 'reconnu')}` : text}
        text={read ? text : text === WAITING ? BY_HAND : ''}
        aside={
          read && (
            <button type="button" className={styles.link} onClick={() => openStock()}>
              Corriger
            </button>
          )
        }
      >
        {some && (
          <div className={styles.circles} aria-hidden="true">
            {foods.map((food) => (
              <span key={food.key} className={styles.circle}>
                <FoodPicture food={pictured(tables, food)} size={33} />
              </span>
            ))}
          </div>
        )}
        {failed && claude && (
          <div className={styles.choices}>
            {here.again && (
              <Button tone={read ? 'secondary' : 'primary'} icon="again" onPress={again}>
                Réessayer
              </Button>
            )}
            <PhotoButton
              camera
              tone={read || here.again ? 'secondary' : 'primary'}
              icon="camera"
              allow={() => true}
              onPhoto={(photo) => void takePhoto(photo, page)}
            >
              Reprendre une photo
            </PhotoButton>
          </div>
        )}
        {(failed || !some) && <AddByHand tone={failed && !claude && !read ? 'primary' : 'secondary'} />}
        {read && (
          <Button tone="primary" wide onPress={() => push({ name: 'feasible' })}>
            Voir les recettes possibles
          </Button>
        )}
      </Panel>
    </>
  );
}

interface PanelProps {
  title: string;
  text?: string;
  aside?: ReactNode;
  children: ReactNode;
}

/** Sous la photo : ce qui se passe, et quoi faire. */
const Panel = ({ title, text, aside, children }: PanelProps) => (
  <div className={styles.panel}>
    <div className={styles.head}>
      <div className={styles.says} role="status">
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </div>
      {aside}
    </div>
    {children}
  </div>
);
