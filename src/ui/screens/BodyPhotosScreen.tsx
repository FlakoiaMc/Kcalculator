import { useState } from 'react';
import { PhotoButton } from '../add/PhotoButton.tsx';
import { BodyPicture, Captioned, spokenPhoto } from '../body/BodyPicture.tsx';
import { pairOf, type Picked, type Side } from '../body/list.ts';
import { addBodyPhoto, datePhoto, deletePhoto, hideKg, readShown, type ShownPhoto } from '../body/photos.ts';
import { ActionRow, cx, DayField, EmptyState, List, Panel, Screen, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { ignoreDoubleTap } from '../kit/press.ts';
import { useNav } from '../nav.ts';
import { shortDay } from '../progress/words.ts';
import { Switch } from '../sport/Switch.tsx';
import styles from '../body/Body.module.css';

const NAMES: Record<Side, string> = { left: 'Photo de gauche', right: 'Photo de droite' };

/** Les photos de progression : deux en grand, choisies dans la bande ; la photo entourée est celle qu'on change. */
export function BodyPhotosScreen() {
  const today = useNav((state) => state.today);
  const [picked, setPicked] = useState<Picked>({});
  const [side, setSide] = useState<Side>('right');
  const [adding, setAdding] = useState(false);
  const read = useLive(readShown, []);
  if (!read) return <Screen title="Photos de progression">{null}</Screen>;
  const { hidden, photos } = read;
  const pair = pairOf(photos, picked) as Record<Side, ShownPhoto | undefined>;
  const active = pair.left ? side : 'right';
  const other = active === 'left' ? 'right' : 'left';
  const chosen = pair[active];

  /** Déjà en face, elle change de place avec celle-ci. */
  const pick = (file: string) =>
    setPicked({
      [active]: file,
      ...(pair[other] && { [other]: pair[other].file === file ? chosen!.file : pair[other].file }),
    });
  const add = async (photo: File) => {
    setAdding(true);
    const file = await addBodyPhoto(photo);
    setAdding(false);
    if (!file) return;
    setSide('right');
    setPicked((before) => ({ ...(before.left && { left: before.left }), right: file }));
  };
  const common = { disabled: adding, allow: () => true, onPhoto: (photo: File) => void add(photo) };

  return (
    <Screen title="Photos de progression">
      {chosen ? (
        <Panel className={styles.card}>
          <div className={styles.pair}>
            {(['left', 'right'] as const).map((at) => {
              const photo = pair[at];
              return (
                photo && (
                  <button
                    key={at}
                    type="button"
                    className={cx(styles.half, pair.left && styles.choice)}
                    aria-label={`${pair.left ? NAMES[at] : 'Photo'}, ${spokenPhoto(photo, today)}`}
                    aria-pressed={at === active}
                    onClick={() => setSide(at)}
                  >
                    <Captioned photo={photo} today={today} />
                  </button>
                )
              );
            })}
          </div>
          {photos.length > 2 && (
            <>
              <p className={styles.quiet}>Touche une photo en grand, puis celle qui la remplace.</p>
              <ul className={styles.strip} aria-label="Toutes les photos">
                {photos.map((photo) => (
                  <li key={photo.file}>
                    <button
                      type="button"
                      className={styles.thumb}
                      aria-label={`Choisir ${spokenPhoto(photo, today)}`}
                      aria-pressed={photo === chosen}
                      onClick={() => pick(photo.file)}
                    >
                      <BodyPicture file={photo.file} small />
                      <span className={styles.day}>{shortDay(photo.day, today)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      ) : (
        <Panel>
          <EmptyState text="Aucune photo. La première servira de point de départ." />
        </Panel>
      )}
      <div className={styles.ways}>
        <PhotoButton camera wide tone="primary" icon="camera" {...common}>
          Prendre une photo
        </PhotoButton>
        <PhotoButton wide {...common}>
          Photothèque
        </PhotoButton>
      </div>
      {chosen && (
        <Section title={pair.left ? NAMES[active] : 'Cette photo'}>
          {/* Le calendrier arrive sous le doigt : un second toucher y choisirait un jour. */}
          <div onClick={ignoreDoubleTap}>
            <List>
              <DayField key={chosen.file} label="Date" value={chosen.day} onChange={(day) => datePhoto(chosen.file, day)} />
              <ActionRow label="Supprimer cette photo" icon="trash" onPress={() => void deletePhoto(chosen)} />
            </List>
          </div>
        </Section>
      )}
      <div className={styles.end}>
        {chosen && (
          <List>
            <li>
              <Switch label="Masquer le poids" checked={hidden} onChange={hideKg} />
            </li>
          </List>
        )}
        <p className={styles.quiet}>
          Gardées sur cet iPhone seulement. La sauvegarde ne les contient pas, et supprimer l'icône les efface.
        </p>
      </div>
    </Screen>
  );
}
