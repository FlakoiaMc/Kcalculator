import { useEffect, useState } from 'react';
import { loadPhoto } from '../../ai/photos.ts';
import { dayTitle } from '../../core/day.ts';
import { Icon } from '../kit/index.ts';
import { usePhoto } from '../photo/MealPicture.tsx';
import { fmtKg, shortDay } from '../progress/words.ts';
import type { ShownPhoto } from './photos.ts';
import styles from './Body.module.css';

/** « jeudi 24 décembre, 80,3 kg », pour VoiceOver. */
export const spokenPhoto = ({ day, kg }: ShownPhoto, today: string) =>
  [dayTitle(day, today), kg !== null && fmtKg(kg)].filter(Boolean).join(', ');

/** L'image seule, 3 sur 4. Sa date est écrite à côté. */
export function BodyPicture({ file, small }: { file: string; small?: boolean }) {
  const url = usePhoto(file);
  const lost = useLost(file, !url);
  return (
    <span className={styles.frame}>
      {url ? (
        <img src={url} alt="" decoding="async" />
      ) : (
        <span className={styles.blank} data-decor>
          <Icon name="gallery" />
          {lost && !small && <span>Image absente de cet iPhone</span>}
        </span>
      )}
    </span>
  );
}

/** Une sauvegarde importée cite des images restées sur l'ancien iPhone : on le dit, plutôt qu'attendre sans fin. */
function useLost(file: string, waiting: boolean): boolean {
  const [lost, setLost] = useState(false);
  useEffect(() => {
    setLost(false);
    if (!waiting) return;
    let gone = false;
    loadPhoto(file).then((photo) => !gone && setLost(!photo), () => !gone && setLost(true));
    return () => void (gone = true);
  }, [file, waiting]);
  return lost;
}

/** L'image, puis son poids en gros et sa date. */
export function Captioned({ photo, today }: { photo: ShownPhoto; today: string }) {
  return (
    <>
      <BodyPicture file={photo.file} />
      <span className={styles.caption}>
        {photo.kg !== null && <span className={styles.kg}>{fmtKg(photo.kg)}</span>}
        <span className={styles.day}>{shortDay(photo.day, today)}</span>
      </span>
    </>
  );
}
