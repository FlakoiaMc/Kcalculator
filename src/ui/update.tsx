import { registerSW } from 'virtual:pwa-register';
import { create } from 'zustand';
import { Button } from './kit/Button.tsx';
import styles from './update.module.css';

/** Présent quand une nouvelle version est installée derrière, prête à remplacer celle qui tourne. */
const useUpdate = create<{ ready?: ServiceWorkerRegistration }>(() => ({}));

/** Hors ligne dès la première ouverture ; une nouvelle version se cherche au lancement et au retour au premier plan (D11). */
export function startUpdates(): void {
  registerSW({
    onNeedReload() {}, // sinon il recharge de lui-même
    onRegisteredSW: (_url, registration) => registration && follow(registration),
  });
}

/** Suit l'enregistrement lui-même : l'annonce de registerSW manque les versions suivantes si une première échoue. */
function follow(registration: ServiceWorkerRegistration) {
  const announce = () => useUpdate.setState({ ready: registration });
  const search = () => void registration.update().catch(() => {}); // sans réseau, ce sera pour la prochaine fois
  registration.addEventListener('updatefound', () => {
    const next = registration.installing;
    if (!registration.active) return; // la toute première installation : rien à recharger
    next?.addEventListener('statechange', () => next.state === 'installed' && announce());
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && search());
  if (registration.active && registration.waiting) announce();
  search();
}

function reload({ waiting }: ServiceWorkerRegistration) {
  // À la toute première visite, la nouvelle version n'attend personne : elle est déjà active.
  if (!waiting) return location.reload();
  // Recharger avant qu'elle soit active rouvrirait l'ancienne.
  waiting.addEventListener('statechange', () => waiting.state === 'activated' && location.reload());
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

/** Entre l'onglet et sa barre : une feuille ou un écran poussé la couvre. */
export function UpdateBanner() {
  const ready = useUpdate((state) => state.ready);
  return (
    // Pas role="status" : c'est celui des annonces, et VoiceOver confondrait les deux.
    <div className={styles.place} aria-live="polite">
      {ready && (
        <div className={styles.banner}>
          <span>Nouvelle version prête.</span>
          <Button onPress={() => reload(ready)}>Recharger</Button>
        </div>
      )}
    </div>
  );
}
