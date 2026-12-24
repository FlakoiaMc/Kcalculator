import { useLayoutEffect, useRef, useState } from 'react';
import { dismissError } from '../errors.ts';
import { Button } from './Button.tsx';
import styles from './ErrorPanel.module.css';

/** Une erreur imprévue : de quoi la recopier, puis reprendre (partie 16). */
export function ErrorPanel({ text }: { text: string }) {
  const panel = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  useLayoutEffect(() => panel.current!.focus({ preventScroll: true }), []);
  // Sans accès au presse-papiers, le texte reste à sélectionner au doigt.
  const copy = () => navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false));
  return (
    <div className={styles.shade}>
      <div ref={panel} className={styles.panel} role="alertdialog" aria-labelledby="erreur" tabIndex={-1}>
        <h2 id="erreur" className={styles.title}>
          Quelque chose n'a pas marché.
        </h2>
        <p className={styles.help}>Copie ce texte pour signaler l'erreur.</p>
        <pre className={styles.text}>{text}</pre>
        <div className={styles.buttons}>
          <Button onPress={() => void copy()}>{copied ? 'Copié' : 'Copier'}</Button>
          <Button onPress={dismissError}>Fermer</Button>
        </div>
      </div>
    </div>
  );
}
