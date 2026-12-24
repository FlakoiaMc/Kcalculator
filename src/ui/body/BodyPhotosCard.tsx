import { useState } from 'react';
import { PhotoButton } from '../add/PhotoButton.tsx';
import { Icon, Panel, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { push, useNav } from '../nav.ts';
import { Captioned, spokenPhoto } from './BodyPicture.tsx';
import { pairOf } from './list.ts';
import { addBodyPhoto, readShown, type ShownPhoto } from './photos.ts';
import styles from './Body.module.css';

/** « Photos de progression » dans Progrès : la première et la dernière, côte à côte. */
export function BodyPhotosCard() {
  const today = useNav((state) => state.today);
  const [adding, setAdding] = useState(false);
  const read = useLive(readShown, []);
  if (!read) return null;
  const { left, right } = pairOf(read.photos, {}) as { left?: ShownPhoto; right?: ShownPhoto };
  const add = async (file: File) => {
    setAdding(true);
    await addBodyPhoto(file);
    setAdding(false);
  };
  const said = [left, right].filter((photo) => !!photo).map((photo) => spokenPhoto(photo, today));
  return (
    <Section title="Photos de progression">
      <Panel className={styles.card}>
        {right ? (
          <button
            type="button"
            className={styles.pair}
            aria-label={left ? `Comparer les photos : ${said.join(' et ')}` : `Voir la photo : ${said[0]}`}
            onClick={() => push({ name: 'bodyPhotos' })}
          >
            {left && <span className={styles.half}><Captioned photo={left} today={today} /></span>}
            <span className={styles.half}><Captioned photo={right} today={today} /></span>
          </button>
        ) : (
          <div className={styles.invite}>
            <span className={styles.ghosts} data-decor>
              <span><Icon name="gallery" /></span>
              <span><Icon name="gallery" /></span>
            </span>
            <p>Une photo de temps en temps, et la première à côté de la dernière.</p>
          </div>
        )}
        <PhotoButton wide icon="camera" disabled={adding} allow={() => true} onPhoto={(file) => void add(file)}>
          Ajouter une photo
        </PhotoButton>
      </Panel>
    </Section>
  );
}
