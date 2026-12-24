import { create } from 'zustand';
import { showError } from './errors.ts';
import { ignoreDoubleTap } from './kit/press.ts';

interface Toast {
  id: number;
  text: string;
  undo?: (() => Promise<void>) | undefined;
}

export const useToast = create<{ current?: Toast | undefined }>()(() => ({}));

let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Une annonce de 5 s, avec « Annuler » si `undo` est donné (J15, J17). La nouvelle remplace l'ancienne. */
export function toast(text: string, undo?: () => Promise<void>): void {
  clearTimeout(timer);
  useToast.setState({ current: { id: nextId++, text, undo } });
  timer = setTimeout(dismiss, 5000);
}

function dismiss() {
  clearTimeout(timer);
  useToast.setState({ current: undefined });
}

export function undoToast(): void {
  const { current } = useToast.getState();
  dismiss(); // d'abord : un second toucher ne trouve plus rien, ni l'annonce, ni ce qu'elle couvrait
  ignoreDoubleTap();
  current?.undo?.().catch(showError);
}
