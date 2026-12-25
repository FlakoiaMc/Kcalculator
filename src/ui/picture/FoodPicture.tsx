import type { CSSProperties } from 'react';
import { emojiOf } from '../../core/emoji.ts';
import { picturesOf, type Pictured } from '../../core/picture.ts';
import { cx } from '../kit/cx.ts';
import styles from './Picture.module.css';
import { usePicture, useSeen } from './usePicture.ts';

/**
 * L'image d'un aliment, dans une boîte de `size` px qui ne bouge pas quand elle arrive (A19) : son emballage, sa photo détourée, sinon son
 * dessin. Le fond est à celui qui l'emploie : un pastel, une carte. Muette pour VoiceOver : le nom est toujours à côté.
 */
export function FoodPicture({ food, size }: { food: Pictured; size: number }) {
  const [box, seen] = useSeen<HTMLSpanElement>();
  const url = usePicture(picturesOf(food), seen);
  return (
    <span ref={box} className={styles.box} style={{ '--box': `${size}px` } as CSSProperties} aria-hidden="true">
      {url ? (
        <img className={food.image_url && url.endsWith(`#${food.image_url}`) ? styles.pack : styles.cutout} src={url} alt="" decoding="sync" />
      ) : (
        <span className={cx(styles.drawing, url === undefined && styles.coming)}>{emojiOf(food.name) ?? '🍽️'}</span>
      )}
    </span>
  );
}
