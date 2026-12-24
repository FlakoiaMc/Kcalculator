import { createContext, useContext } from 'react';
import type { Layer } from './nav.ts';

/** Ce qu'un écran poussé ou une feuille sait de sa place dans la pile. Donné par Shell.tsx, lu par le kit et useLive. */
export interface LayerInfo {
  id: number;
  /** Au-dessus de tout : le seul qui reçoit les touchers et la voix. */
  top: boolean;
  /** Fermé, il finit sa sortie. */
  leaving: boolean;
  /** Arrive sans animation : une feuille qui descend le découvre. */
  quiet: boolean;
  /** À appeler quand la sortie est finie. */
  gone: () => void;
}

export const LayerContext = createContext<LayerInfo>({ id: 0, top: true, leaving: false, quiet: true, gone: () => {} });
export const useLayer = () => useContext(LayerContext);

export interface Shown {
  layer: Layer;
  leaving: boolean;
  quiet: boolean;
}

/** Ce qui se voit : la pile, puis, au-dessus, ce qui finit de sortir. `instant` : iOS a déjà animé la sortie. */
export function nextShown(shown: readonly Shown[], layers: readonly Layer[], instant: boolean): Shown[] {
  const leaving = instant
    ? []
    : shown.filter(({ layer }) => !layers.some(({ id }) => id === layer.id)).map((item) => ({ ...item, leaving: true }));
  const current = layers.map((layer) => {
    const known = shown.find((item) => item.layer.id === layer.id);
    return { layer, leaving: false, quiet: known?.quiet ?? leaving.length > 0 };
  });
  return [...current, ...leaving];
}
