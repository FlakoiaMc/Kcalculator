import { useEffect, useState } from 'react';
import { loadPhoto } from '../../ai/photos.ts';
import { emojisOf } from '../../core/emoji.ts';
import type { LineView } from '../../db/journal.ts';
import { cx } from '../kit/cx.ts';
import { photoCache } from './cache.ts';
import styles from './MealPicture.module.css';

const takePhoto = photoCache(openPhoto, (url) => URL.revokeObjectURL(url));

/** Décodée une fois avant d'être montrée : un fichier abîmé ne laisse pas une image cassée. */
async function openPhoto(name: string): Promise<string | null> {
  const photo = await loadPhoto(name);
  if (!photo) return null;
  (await createImageBitmap(photo)).close();
  return URL.createObjectURL(photo);
}

/** undefined : pas encore lue. null : absente ou illisible ; l'entrée reste utilisable sans elle. */
export function usePhoto(name: string | null): string | null | undefined {
  const [found, setFound] = useState<{ name: string; url: string | null }>();
  useEffect(() => {
    if (!name) return;
    let gone = false;
    const { url, release } = takePhoto(name);
    void url.then((ready) => !gone && setFound({ name, url: ready }));
    return () => {
      gone = true;
      release();
    };
  }, [name]);
  return found?.name === name ? found?.url : undefined;
}

interface MealPictureProps {
  photo: string | null;
  lines: readonly LineView[];
  /** Assombrie, pendant l'analyse. */
  dimmed?: boolean;
}

/** L'image d'un repas : sa photo, sinon un dessin par aliment. Muette pour VoiceOver : le nom est à côté. */
export function MealPicture({ photo, lines, dimmed }: MealPictureProps) {
  const url = usePhoto(photo);
  if (url) return <img className={cx(styles.photo, dimmed && styles.dimmed)} src={url} alt="" decoding="async" />;
  const drawings = emojisOf(lines);
  return (
    <span className={styles.tile} data-count={Math.max(drawings.length, 1)} aria-hidden="true">
      {(drawings.length ? drawings : ['🍽️']).map((drawing) => (
        <span key={drawing}>{drawing}</span>
      ))}
    </span>
  );
}
