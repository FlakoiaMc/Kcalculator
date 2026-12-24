import { Screen } from '../kit/index.ts';

/** Ébauche : lire un code-barres (P1). `entryId` : l'entrée à compléter. `replaceLineId` : la ligne dont on change l'aliment. */
export function ScannerScreen(_: { entryId?: number; replaceLineId?: number }) {
  return <Screen title="Code-barres">{null}</Screen>;
}
