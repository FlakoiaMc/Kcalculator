import type { CSSProperties, ReactNode, Ref } from 'react';
import { cx } from '../kit/cx.ts';
import styles from './Picture.module.css';

interface PlateProps {
  /** L'image déjà ouverte : usePicture, usePhoto. */
  url: string | null | undefined;
  /** Son diamètre, en px. */
  size: number;
  /** En tête d'une Fiche : le panneau en recouvre le bas. */
  stage?: boolean;
  /** À la place, tant qu'il n'y a pas d'image. */
  children?: ReactNode;
  /** Sa place à l'écran, pour ne charger que ce qu'on voit : useSeen. */
  ref?: Ref<HTMLSpanElement>;
}

/** Un plat vu du dessus, coupé en rond et posé avec son ombre (partie 6). Muet pour VoiceOver : le nom est à côté. */
export function Plate({ url, size, stage, children, ref }: PlateProps) {
  return (
    <span ref={ref} className={cx(styles.plate, stage && styles.stage)} style={{ '--box': `${size}px` } as CSSProperties} aria-hidden="true">
      {url ? <img src={url} alt="" decoding="sync" /> : <span className={styles.bare}>{children}</span>}
    </span>
  );
}

/** Un emballage vu de face, un peu penché, en tête de la fiche d'un produit (A20). */
export const Package = ({ url }: { url: string }) => <img className={styles.package} src={url} alt="" decoding="sync" />;
