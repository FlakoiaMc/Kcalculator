/** La photo prise depuis la feuille d'ajout, le temps que l'écran s'ouvre : la pile d'écrans, gardée en base, ne porte pas d'image. */
let held: Blob | undefined;

export const holdPhoto = (photo?: Blob): void => {
  held = photo;
};
export const heldPhoto = (): Blob | undefined => held;
