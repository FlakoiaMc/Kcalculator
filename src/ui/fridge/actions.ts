import { reducePhoto } from '../../ai/image.ts';
import { savePhoto } from '../../ai/photos.ts';
import { wakeFridge } from '../../ai/fridge.ts';
import { PER } from '../../core/foodForm.ts';
import { fmtKcal } from '../../core/format.ts';
import { addPhoto, putBack, startScan, takeAway, type Known, type Place, type StockItem } from '../../db/stock.ts';
import { showError } from '../errors.ts';
import { write } from '../live.ts';
import { openSheet, push, useNav } from '../nav.ts';
import { toast } from '../toast.ts';

/** Ce que font le frigo photographié et « Dans mon frigo ». */

let busy = false;

/** Une photo prise (F1). `to` : 'new' commence un autre scan, 'more' complète celui-ci, un rang reprend une photo où rien n'est reconnu. */
export async function takePhoto(file: File, to: 'new' | 'more' | number): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const photo = await prepared(file);
    if (!photo) return toast("Cette image ne s'ouvre pas. Choisis-en une autre.");
    await write((db) => (to === 'new' ? startScan(db, useNav.getState().today, photo) : addPhoto(db, photo, to === 'more' ? undefined : to)));
    void wakeFridge(to === 'new');
  } catch (error) {
    showError(error);
  } finally {
    busy = false;
  }
}

/** Réduite et rangée (I2, D12), avec les dimensions que Claude verra : ses cadres s'y mesurent. */
async function prepared(file: File) {
  let small: Blob;
  let size: ImageBitmap;
  try {
    small = await reducePhoto(file);
    size = await createImageBitmap(small);
  } catch {
    return undefined;
  }
  const { width, height } = size;
  size.close();
  return { file: await savePhoto(small), width, height };
}

/** Un aliment tel que l'écran le montre. `rank` : son cadre sur la photo ; `others` : à quoi d'autre Claude pensait (I10). */
export type Shown = Pick<StockItem, 'key' | 'name'> & Known & { rank?: number; others?: readonly string[] };

export const perText = ({ basis }: Known): string => `pour ${PER[basis ?? 'g']}`;

/** Toucher un cadre ou une tuile ouvre l'aliment, à corriger ou à retirer (F3, F4). `fix` : comment cet écran le corrige. */
export const openFood = (food: Shown, fix: () => void): void =>
  openSheet({
    name: 'menu',
    title: `${food.name}, ${fmtKcal(food.kcal)} ${perText(food)}`,
    actions: [
      { label: 'Corriger', icon: 'edit', run: fix },
      { label: 'Retirer', icon: 'trash', run: () => void remove({ place: 'fridge', key: food.key, ...(food.rank !== undefined && { rank: food.rank }) }, food.name) },
    ],
  });

export async function remove(from: Place, name: string): Promise<void> {
  const taken = await write((db) => takeAway(db, from));
  if (taken) toast(`Retiré : ${name}`, () => write((db) => putBack(db, taken)));
}

/** Ce que « Dans mon frigo » ouvre en arrivant : de quoi ajouter, ou un aliment à corriger. */
export interface Ask {
  place: StockItem['place'];
  fix?: Shown;
}
let asked: Ask | undefined;
export const askedNow = (): Ask | undefined => asked;
export const forgetAsk = (): void => void (asked = undefined);
export function openStock(ask?: Ask): void {
  asked = ask;
  push({ name: 'stock' });
}
