import { useState } from 'react';
import { Button } from '../ui/kit/Button.tsx';
import styles from './screens.module.css';

/** Ce qui s'affiche quand l'appli ne peut pas. « Réessayer » recharge : tout repart de zéro, même sans réseau. */
const retry = () => location.reload();

export function AlreadyOpen() {
  return (
    <main className={styles.page}>
      <h1>KCalculator est déjà ouverte ailleurs.</h1>
      <p>Ferme l'autre fenêtre, puis réessaie.</p>
      <Button tone="primary" wide onPress={retry}>
        Réessayer
      </Button>
    </main>
  );
}

/** Partie 16 : le texte à copier vient d'errorText, sans clé ni photo. */
export function Failure({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <main className={styles.page}>
      <h1>KCalculator s'est arrêtée.</h1>
      <p>Réessaie. Si ça recommence, copie ce texte : il décrit le problème.</p>
      <p className={styles.report}>{text}</p>
      <Button wide onPress={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}>
        {copied ? 'Copié' : 'Copier'}
      </Button>
      <Button tone="primary" wide onPress={retry}>
        Réessayer
      </Button>
    </main>
  );
}
