import { create } from 'zustand';
import type { Db } from '../../db/db.ts';
import { toast } from '../toast.ts';

/** Des données inventées, pour la galerie. */
export interface DemoLine {
  id: number;
  name: string;
  quantity: string;
  state: 'cru' | 'cuit' | null;
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

export const LINES: DemoLine[] = [
  { id: 1, name: 'Oeuf cru', quantity: '2 × œuf sans coquille · 100 g', state: 'cru', kcal: 140, protein: 13, carbs: 0.3, fat: 9.8 },
  { id: 2, name: 'Riz blanc, cuit, sans sel ajouté', quantity: '150 g', state: 'cuit', kcal: 233, protein: 4.4, carbs: 51, fat: 0.6 },
  { id: 3, name: 'Tomate, sans précision (aliment moyen)', quantity: '1 tomate · 120 g', state: null, kcal: 23, protein: 1, carbs: 2.7, fat: 0.3 },
  { id: 4, name: 'Barre aux céréales du placard', quantity: '40 g', state: null, kcal: null, protein: null, carbs: null, fat: null },
];

/** De quoi retrouver une saisie interrompue (D4) sans base : les brouillons vont dans sessionStorage. */
export const demoDb = {
  all: async () => Object.entries(sessionStorage).map(([key, value]) => ({ key, value })),
  run: async (_sql: string, [key, value]: [string, string?]) =>
    value === undefined ? sessionStorage.removeItem(key) : sessionStorage.setItem(key, value),
} as unknown as Db;

/** Une écriture lente, comme une vraie base. */
const later = () => new Promise<void>((resolve) => setTimeout(resolve, 60));

export const useDemo = create<{ lines: DemoLine[]; name: string; portions: number; grams: number }>()(() => ({
  lines: LINES,
  name: '',
  portions: 1.5,
  grams: 150,
}));

export async function saveDemo(change: Partial<{ name: string; portions: number; grams: number }>): Promise<void> {
  await later();
  useDemo.setState(change);
}

export async function removeLine(line: DemoLine): Promise<void> {
  const before = useDemo.getState().lines;
  await later();
  useDemo.setState({ lines: before.filter((other) => other.id !== line.id) });
  toast(`${line.name} supprimé`, async () => useDemo.setState({ lines: before }));
}
