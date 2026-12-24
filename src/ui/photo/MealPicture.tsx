import { useEffect, useState } from 'react';
import { loadPhoto } from '../../ai/photos.ts';
import { emojisOf } from '../../core/emoji.ts';
import type { LineView } from '../../db/journal.ts';
import { cx } from '../kit/cx.ts';
import styles from './MealPicture.module.css';

/** Une adresse par photo, gardée tant que l'appli est ouverte : le journal se relit sans recharger ses images. */
const urls = new Map<string, Promise<string | undefined>>();

/** undefined : pas encore lue, effacée ou illisible. L'entrée reste utilisable sans elle. */
export function usePhoto(name: string | null): string | undefined {
  const [found, setFound] = useState<{ name: string; url: string | undefined }>();
  useEffect(() => {
    if (!name) return;
    let gone = false;
    let url = urls.get(name);
    if (!url) {
      url = loadPhoto(name).then((photo) => photo && URL.createObjectURL(photo), () => undefined);
      urls.set(name, url);
    }
    void url.then((ready) => {
      if (!ready) urls.delete(name); // une analyse vient peut-être de la ranger
      if (!gone) setFound({ name, url: ready });
    });
    return () => void (gone = true);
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
