import { z } from 'zod';
import type { AiAnalysis, AiChoice, AiLabel } from '../core/ai.ts';

/** La réponse ne suit pas le schéma, ou porte une clé de trop : calories, par exemple (I3). */
export class AnswerError extends Error {}

/** Haiku change parfois la casse d'une valeur d'énumération. */
const oneOf = <const T extends readonly [string, ...string[]]>(values: T) => z.string().toLowerCase().pipe(z.enum(values));

const ENERGY = String.raw`(?:k?cal|kj|kilocalories?|calories?|kilojoules?)(?!\p{L})`;
const TOLD = new RegExp(String.raw`[\s,;:(–-]*\d[\d\s.,]*${ENERGY}\s*\)?|${ENERGY}\s*[:=]?\s*\d[\d\s.,]*`, 'giu');
/** Règle 1 : l'IA ne dit pas de calories, même au détour d'un nom. */
const withoutEnergy = (name: string) => name.replace(TOLD, '').trim();
/** Une phrase, elle, ne se tronque pas : elle disparaît. */
const silent = z.string().transform((text) => (withoutEnergy(text) === text.trim() ? text : ''));
const names = z.array(z.string()).transform((list) => list.map(withoutEnergy).filter(Boolean));

const analysis = z
  .strictObject({
    statut: oneOf(['ok', 'aucun_aliment', 'illisible']),
    message: silent,
    // Vide, l'entrée prend le nom de ses lignes (J8).
    nom_entree: silent,
    lignes: z.array(
      z.strictObject({
        ligne: z.int(),
        nom: z.string().transform(withoutEnergy),
        termes: names,
        alternatives: names,
        marque: z.string(),
        etat: oneOf(['cru', 'cuit', 'frit', 'sec', 'liquide', 'inconnu']),
        quantite: z.number().nonnegative(),
        unite: oneOf(['g', 'ml', 'piece', 'tranche', 'cuillere_a_soupe', 'cuillere_a_cafe', 'verre', 'bol', 'poignee']),
        grammes: z.number().nonnegative(),
        origine: oneOf(['donnee', 'vue', 'supposee']),
      }),
    ),
  })
  // Sans ligne, l'entrée resterait en attente pour toujours (I12).
  .refine(({ statut, lignes }) => statut !== 'ok' || lignes.length > 0, { path: ['lignes'] });

const choice = z.strictObject({ choix: z.array(z.strictObject({ ligne: z.int(), candidat: z.int() })) });

const printed = z.number().nullable();
const label = z.strictObject({
  statut: oneOf(['ok', 'illisible']),
  nom: z.string(),
  marque: z.string(),
  base: oneOf(['100g', '100ml']),
  kcal: printed,
  kj: printed,
  proteines: printed,
  glucides: printed,
  lipides: printed,
  sucres: printed,
  fibres: printed,
  sel: printed,
});

function read<T>(schema: z.ZodType<T>, json: unknown): T {
  const result = schema.safeParse(json);
  if (result.success) return result.data;
  // L'endroit et la sorte de faute, jamais ce que l'IA a écrit.
  const faults = result.error.issues.map(({ path, code }) => `${path.join('.') || 'réponse'} (${code})`);
  throw new AnswerError(`Réponse refusée : ${faults.slice(0, 5).join(', ')}`);
}

/** Lève AnswerError. */
export const readAnalysis = (json: unknown): AiAnalysis => read(analysis, json);

/** Lève AnswerError. */
export const readChoice = (json: unknown): AiChoice => read(choice, json);

/** Lève AnswerError. */
export const readLabel = (json: unknown): AiLabel => read(label, json);
