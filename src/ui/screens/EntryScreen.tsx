import { Screen } from '../kit/index.ts';

/** Ébauche : une entrée (partie 6). `lineId` : la ligne à ouvrir en arrivant. */
export function EntryScreen({ entryId }: { entryId: number; lineId?: number }) {
  return <Screen title="Entrée">{entryId}</Screen>;
}
