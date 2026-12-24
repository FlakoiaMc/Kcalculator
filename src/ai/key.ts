import { create } from 'zustand';

/** La clé Claude (I1) : dans localStorage['kcal.key'], lue par ce fichier seul. Ni base, ni export, ni erreur ne la porte. */
const PLACE = 'kcal.key';

const useStored = create<{ has: boolean }>()(() => ({ has: typeof localStorage !== 'undefined' && !!localStorage.getItem(PLACE) }));

export const readKey = (): string | null => localStorage.getItem(PLACE);
/** Pour un écran : une clé est-elle là ? */
export const useHasKey = (): boolean => useStored((state) => state.has);
export const hasKey = (): boolean => useStored.getState().has;

export function saveKey(key: string): void {
  localStorage.setItem(PLACE, key);
  useStored.setState({ has: true });
}

export function removeKey(): void {
  localStorage.removeItem(PLACE);
  useStored.setState({ has: false });
}
