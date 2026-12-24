import { useLayoutEffect, useRef, useState } from 'react';
import { undoToast, useToast } from '../toast.ts';
import { move } from './motion.ts';
import styles from './Toaster.module.css';

/** L'annonce, au-dessus de tout. Partie, elle reste un instant : un second toucher sur « Annuler » ne traverse pas. */
export function Toaster() {
  const current = useToast((state) => state.current);
  const [shown, setShown] = useState(current);
  if (current && current !== shown) setShown(current);
  const pill = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!pill.current || !shown) return;
    const hidden = { opacity: 0, transform: 'translateY(12px)' };
    const visible = { opacity: 1, transform: 'none' };
    if (current) void move(pill.current, hidden, visible);
    else void move(pill.current, visible, hidden, true).then(() => setShown((toast) => (toast === shown ? undefined : toast)));
  }, [current, shown]);

  return (
    <div className={styles.place} role="status">
      {shown && (
        <div key={shown.id} ref={pill} className={styles.pill}>
          <span className={styles.text}>{shown.text}</span>
          {shown.undo && (
            <button type="button" className={styles.undo} disabled={!current} onClick={undoToast}>
              Annuler
            </button>
          )}
        </div>
      )}
    </div>
  );
}
