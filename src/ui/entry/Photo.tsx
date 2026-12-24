import { useEffect, useState } from 'react';
import { loadPhoto } from '../../ai/photos.ts';
import styles from './Entry.module.css';

/** La photo d'un repas en attente. Effacée ou illisible, elle ne s'affiche pas : l'entrée reste utilisable sans elle. */
export function Photo({ name }: { name: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let made: string | undefined;
    let gone = false;
    loadPhoto(name).then(
      (photo) => {
        if (!photo || gone) return;
        made = URL.createObjectURL(photo);
        setUrl(made);
      },
      () => {},
    );
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [name]);
  return url && <img className={styles.photo} src={url} alt="Photo du repas" />;
}
