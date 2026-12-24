import { create } from 'zustand';
import { useNav, type Screen, type Sheet, type Tab } from './nav.ts';

/** Une erreur imprévue affiche un texte à copier (partie 16). App.tsx montre le panneau. */
export const useError = create<{ text?: string }>()(() => ({}));

const TABS: Record<Tab, string> = { home: 'Accueil', progress: 'Progrès', settings: 'Réglages' };
const LAYERS: Record<Screen['name'] | Sheet['name'], string> = {
  entry: 'Entrée',
  food: 'Aliment',
  targets: 'Cibles',
  setups: 'Setups',
  weights: 'Pesées',
  badges: 'Jalons',
  bodyPhotos: 'Photos de progression',
  welcome: 'Bienvenue',
  score: 'Score du jour',
  recipe: 'Recette',
  workout: 'Sport',
  copy: 'Copier vers',
  portion: 'Portion',
  estimate: 'Estimation',
  sources: 'Sources',
  scanner: 'Code-barres',
  label: 'Étiquette',
  correction: 'Corriger',
  add: 'Ajouter',
  menu: 'Menu',
  confirm: 'Confirmation',
  calendar: 'Calendrier',
};

function screenName(): string {
  const { layers, tab } = useNav.getState();
  const top = layers.at(-1);
  return top ? LAYERS[top.kind === 'screen' ? top.screen.name : top.sheet.name] : TABS[tab];
}

/** Écran, code, message. Ni clé, ni photo. */
export function errorText(error: unknown, screen: string): string {
  const { code, name, message } = (error ?? {}) as Partial<Error> & { code?: unknown };
  const safe = String(message ?? error)
    .replace(/sk-ant-[\w-]+/g, '[clé]')
    .replace(/(data:[\w/+.-]+;base64,)?[A-Za-z0-9+/]{200,}=*/g, '[photo]');
  return `Écran : ${screen}\nCode : ${code ?? name ?? 'inconnu'}\nMessage : ${safe}`;
}

/** La première erreur reste affichée : les suivantes en découlent souvent. */
export function showError(error: unknown): void {
  if (!useError.getState().text) useError.setState({ text: errorText(error, screenName()) });
}

export function dismissError(): void {
  useError.setState({ text: undefined });
}
