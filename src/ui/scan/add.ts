import { timeOf } from '../../core/day.ts';
import type { Db } from '../../db/db.ts';
import { rememberChoice } from '../../db/analysis.ts';
import { changeFood, createEntry } from '../../db/journal.ts';
import { bornEntry } from '../add/add.ts';
import { write } from '../live.ts';
import { back, closeSheet, openSheet, push, useNav, type Layer } from '../nav.ts';

const isAdd = (layer: Layer | undefined) => layer?.kind === 'sheet' && layer.sheet.name === 'add';
const scannerOf = (layerId: number) => {
  const layer = useNav.getState().layers.find(({ id }) => id === layerId);
  return layer?.kind === 'screen' && layer.screen.name === 'scanner' ? layer.screen : undefined;
};

/**
 * Même règle que la feuille d'ajout (J5, J6) : l'entrée naît avec sa première ligne, dans la même écriture, au jour affiché
 * et à l'heure du moment. Le scanner et la feuille qu'il couvre la retiennent : la suite la rejoint, d'où qu'elle vienne.
 */
export async function addScanned(layerId: number, addLine: (tx: Db, entryId: number) => Promise<number>): Promise<void> {
  const { day } = useNav.getState();
  const time = timeOf(new Date());
  const born = await bornEntry();
  const known = scannerOf(layerId)?.entryId ?? born;
  const entryId = await write(async (tx) => {
    const id = known ?? (await createEntry(tx, { day, time }));
    await addLine(tx, id);
    return id;
  });
  if (!scannerOf(layerId)?.entryId) retain(layerId, entryId);
}

function retain(layerId: number, entryId: number) {
  const { layers } = useNav.getState();
  const at = layers.findIndex(({ id }) => id === layerId);
  if (at < 0) return; // l'écran s'est fermé pendant l'écriture
  const sheet = layers.findLastIndex((layer, i) => i < at && isAdd(layer));
  useNav.setState({
    layers: layers.map((layer, i) => {
      if (i === at && layer.kind === 'screen' && layer.screen.name === 'scanner')
        return { ...layer, screen: { ...layer.screen, entryId } };
      if (i === sheet && layer.kind === 'sheet' && layer.sheet.name === 'add')
        return { ...layer, sheet: { ...layer.sheet, entryId } };
      return layer;
    }),
  });
}

/** « Ajouter » revient au journal, ou à l'entrée qu'on complétait : la feuille d'ajout se ferme avec le scanner. */
export function leaveScanner(layerId: number): void {
  if (!scannerOf(layerId)) return;
  if (useNav.getState().layers.some(isAdd)) closeSheet();
  else back();
}

/** Le produit remplace l'aliment de la ligne (J13), qui s'ouvre. */
export async function replaceWith(layerId: number, foodId: number): Promise<void> {
  const { entryId, replaceLineId } = scannerOf(layerId) ?? {};
  if (!replaceLineId) return;
  await write(async (tx) => {
    await rememberChoice(tx, replaceLineId, foodId);
    await changeFood(tx, replaceLineId, foodId);
  });
  leaveScanner(layerId);
  if (entryId) push({ name: 'entry', entryId, lineId: replaceLineId });
}

/** Laisse le scanner pour la recherche (P7) : la feuille d'ajout dessous, ou une neuve pour la même entrée. */
export function chooseFood(layerId: number): void {
  const { entryId, replaceLineId } = scannerOf(layerId) ?? {};
  back();
  if (!isAdd(useNav.getState().layers.at(-1)))
    openSheet({ name: 'add', ...(entryId && { entryId }), ...(replaceLineId && { replaceLineId }) });
}

/** L'étiquette crée ou corrige la fiche de ce code (I15) ; acceptée, elle rejoint l'entrée comme « Ajouter ». */
export function readLabel(layerId: number, barcode: string): void {
  const { entryId, replaceLineId } = scannerOf(layerId) ?? {};
  push({ name: 'label', barcode, ...(entryId && { entryId }), ...(replaceLineId && { replaceLineId }) });
}

/** La fiche se crée d'après l'emballage, code gardé (P7) ; elle rejoint l'entrée comme depuis la recherche. */
export function createWithCode(layerId: number, barcode: string): void {
  chooseFood(layerId);
  push({ name: 'food', barcode });
}
