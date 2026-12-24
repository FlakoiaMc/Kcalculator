import { useEffect, useRef, useState } from 'react';
import { emojisOf } from '../../core/emoji.ts';
import type { Values } from '../../core/types.ts';
import styles from './Entry.module.css';

/** La photo du repas, d'un bord à l'autre sous « Retour » et ⋯. Une fois défilée, elle rend son fond à la barre. */
export function Cover({ url }: { url: string }) {
  const cover = useRef<HTMLDivElement>(null);
  const [past, setPast] = useState(false);
  useEffect(() => {
    const element = cover.current!;
    // 90 px : la barre et l'encoche, que la photo doit encore dépasser.
    const watcher = new IntersectionObserver(([entry]) => setPast(!entry!.isIntersecting), {
      root: element.closest('[data-scroll]'),
      rootMargin: '-90px 0px 0px',
    });
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);
  return (
    <div ref={cover} className={styles.cover} data-past={past || undefined}>
      <img src={url} alt="Photo du repas" decoding="async" />
    </div>
  );
}

/** Sans photo : les aliments en dessins. Muets pour VoiceOver, leurs noms sont plus bas. */
export function Drawings({ lines }: { lines: readonly { name: string; amounts: Values }[] }) {
  const drawings = emojisOf(lines);
  return (
    <div className={styles.drawings} aria-hidden="true">
      {(drawings.length ? drawings : ['🍽️']).map((drawing) => (
        <span key={drawing}>{drawing}</span>
      ))}
    </div>
  );
}
