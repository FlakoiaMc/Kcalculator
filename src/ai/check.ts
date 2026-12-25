import { ANALYSIS } from './contract.ts';

/** La seconde lecture d'une photo (I18) : la même liste, revue ligne par ligne devant l'image. Même schéma, donc jamais de calories. */
export const CHECK = {
  system: `Tu vérifies l'analyse d'une photo de repas. Tu reçois la photo, puis la liste numérotée qu'une première lecture en a tirée. L'application cherche ensuite les valeurs nutritionnelles dans sa propre base.
`,
  schema: ANALYSIS.schema,
};
