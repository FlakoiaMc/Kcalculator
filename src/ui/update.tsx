import { registerSW } from 'virtual:pwa-register';

/** Ébauche : nouvelle version (D11). Hors ligne dès la première ouverture ; une nouvelle version attend la fermeture de l'appli. */
export function startUpdates(): void {
  registerSW();
}

/** Entre l'onglet et sa barre : une feuille ou un écran poussé la couvre. */
export function UpdateBanner() {
  return null;
}
