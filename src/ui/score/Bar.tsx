import styles from './Score.module.css';

/** Une barre fine ; le nombre est écrit à côté. `ratio` : de 0 à 1. */
export function Bar({ ratio }: { ratio: number }) {
  return (
    <span className={styles.bar} style={{ display: 'block' }} aria-hidden="true">
      <span style={{ width: `${100 * ratio}%` }} />
    </span>
  );
}
