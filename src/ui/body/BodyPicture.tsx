import { dayTitle } from '../../core/day.ts';
import { Icon } from '../kit/index.ts';
import { usePhoto } from '../photo/MealPicture.tsx';
import { fmtKg, shortDay } from '../progress/words.ts';
import type { ShownPhoto } from './photos.ts';
import styles from './Body.module.css';

/** « le 17 déc. » : la pesée est d'un autre jour que la photo. */
const weighedOn = ({ day, weighing }: ShownPhoto, today: string) =>
  weighing && weighing.day !== day && `le ${shortDay(weighing.day, today)}`;

/** « jeudi 24 décembre, 80,3 kg le 17 déc. », pour VoiceOver. */
export const spokenPhoto = (photo: ShownPhoto, today: string) =>
  [dayTitle(photo.day, today), photo.weighing && [fmtKg(photo.weighing.kg), weighedOn(photo, today)].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');

/** L'image seule, 3 sur 4. Sa date est écrite à côté. */
export function BodyPicture({ file, small }: { file: string; small?: boolean }) {
  const url = usePhoto(file);
  return (
    <span className={styles.frame}>
      {url ? (
        <img src={url} alt="" decoding="async" loading={small ? 'lazy' : 'eager'} />
      ) : (
        <span className={styles.blank} data-decor>
          <Icon name="gallery" />
          {url === null && !small && <span>Image absente de cet iPhone</span>}
        </span>
      )}
    </span>
  );
}

/** L'image, sa date, puis le poids en gros, avec son jour si ce n'est pas celui de la photo. */
export function Captioned({ photo, today }: { photo: ShownPhoto; today: string }) {
  const other = weighedOn(photo, today);
  return (
    <>
      <BodyPicture file={photo.file} />
      <span className={styles.caption}>
        <span className={styles.day}>{shortDay(photo.day, today)}</span>
        {photo.weighing && (
          <span className={styles.kg}>
            {fmtKg(photo.weighing.kg)} {other && <small>{other}</small>}
          </span>
        )}
      </span>
    </>
  );
}
