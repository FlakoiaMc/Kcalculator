import { useRef, useState } from 'react';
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

interface LostProps {
  /** Rend la phrase à montrer si le fichier est refusé. */
  onImport: (file: File) => Promise<string | undefined>;
  onFresh: () => void;
}

/** La base a disparu : iOS l'a effacée, ou la mémoire du site l'a été. Le dire, plutôt que rouvrir vide (D9). */
export function Lost({ onImport, onFresh }: LostProps) {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string>();
  const load = async (file: File) => {
    setBusy(true);
    setRefusal(await onImport(file));
    setBusy(false);
  };
  return (
    <main className={styles.page}>
      <h1>Tes repas ne sont plus sur cet iPhone.</h1>
      <p>L'appli les gardait ici et ne les retrouve pas. Une sauvegarde les ramène.</p>
      <div role="status">{refusal && <p>{refusal}</p>}</div>
      <Button tone="primary" wide disabled={busy} onPress={() => picker.current!.click()}>
        Importer une sauvegarde
      </Button>
      {/* Sans `accept` : iOS griserait un .db. */}
      <input
        ref={picker}
        type="file"
        hidden
        aria-label="Fichier de sauvegarde"
        onChange={({ target }) => {
          const [file] = target.files!;
          target.value = ''; // le même fichier peut se choisir deux fois
          if (file) void load(file);
        }}
      />
      <Button wide disabled={busy} onPress={onFresh}>
        Repartir de zéro
      </Button>
    </main>
  );
}
