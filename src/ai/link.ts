import type { AiLine, AiLink } from '../core/ai.ts';
import { toQuantity } from '../core/match.ts';
import { stateOf, type Prepared } from '../core/search.ts';
import type { FoodItem } from '../core/types.ts';
import type { Db } from '../db/db.ts';
import { rawFood, type LinkLine, type LinkRecipe } from '../db/links.ts';
import type { RecipeTables } from '../recipes/tables.ts';
import { chooseFoods, matchFoods } from './analyse.ts';
import { AnswerError, readLink } from './answers.ts';
import { AiError, aiMessage, type ask } from './client.ts';

/** Lire une recette sur une page (R13, I22). Claude rend des aliments et des grammes ; l'appli en fait une recette, à montrer pour accord. */
export interface LinkTools {
  ask: typeof ask;
  db: Db;
  foods: readonly Prepared<FoodItem>[];
  tables: RecipeTables | null;
  signal?: AbortSignal;
}

/** Pourquoi il n'y a pas de recette. `again` : un nouvel essai peut suffire. */
export interface Refusal {
  text: string;
  again: boolean;
}

/** L'outil de Claude ne lit pas une adresse plus longue. */
const LONGEST = 250;

/** L'adresse à lire, complétée (R13) et raccourcie (I22). null : ce n'en est pas une. */
export function addressOf(text: string): string | null {
  const typed = text.trim();
  if (/\s/.test(typed)) return null;
  let url: URL;
  try {
    url = new URL(typed.includes('://') ? typed : `https://${typed}`);
  } catch {
    return null;
  }
  // Une adresse e-mail se lirait comme un nom d'utilisateur : elle ne part pas chez Claude.
  if (!/^https?:$/.test(url.protocol) || url.username || !/\.[a-z][a-z\d-]+$/.test(url.hostname)) return null;
  if (url.href.length > LONGEST) url.search = url.hash = '';
  return url.href;
}

const SILENT: Refusal = { text: 'La page ne répond pas.', again: true };
/** Le tableau de la partie 10. */
const UNREAD: Record<string, Refusal> = {
  url_not_allowed: { text: 'Ce site ne se laisse pas lire.', again: false },
  ...{ url_not_accessible: SILENT, unavailable: SILENT, too_many_requests: SILENT },
};

export async function readRecipe(address: string, tools: LinkTools): Promise<{ recipe: LinkRecipe } | Refusal> {
  try {
    const { json, unread } = await tools.ask('link', { text: address }, tools.signal);
    if (unread && UNREAD[unread]) return UNREAD[unread];
    const link = readLink(json);
    // Une page restée fermée n'a pas de recette, même si Claude en propose une. Une seconde lecture refusée, elle, vient après la bonne.
    const opened = !unread || unread === 'max_uses_exceeded';
    if (link.statut !== 'ok' || !opened) return { text: link.message || 'Pas de recette sur cette page.', again: false };
    return { recipe: await recipeOf(address, link, tools) };
  } catch (error) {
    if (!(error instanceof AiError || error instanceof AnswerError)) throw error;
    return { text: aiMessage(error), again: error instanceof AiError && ['offline', 'busy'].includes(error.reason) };
  }
}

async function recipeOf(address: string, { titre, portions, portions_estimees, minutes, ingredients }: AiLink, tools: LinkTools): Promise<LinkRecipe> {
  const asked = ingredients.map(({ nom, termes, etat, grammes }, i) => lineOf(nom, grammes, { ligne: i + 1, termes, etat }));
  const foodIds = await foodsOf(asked, tools);
  const items = new Map(tools.foods.map(({ item }) => [item.id, item]));
  const lines = ingredients.map(({ nom, quantite, grammes }, i): LinkLine => {
    const foodId = foodIds[i] ?? null;
    const basis = (foodId !== null && items.get(foodId)?.basis) || 'g';
    return { id: i + 1, said: quantite.trim(), name: nom || 'Aliment', foodId, grams: grammes, origin: 'given', ...toQuantity(asked[i]!, basis, []).quantity };
  });
  return { address, title: titre, portions, estimated: portions_estimees, minutes: Math.round(minutes) || null, photo: null, lines };
}

/** Un ingrédient, comme une ligne d'analyse : le même rapprochement (I6), les mêmes quantités (I8). */
export const lineOf = (nom: string, grammes: number, more: Partial<AiLine> = {}): AiLine => ({
  ...{ ligne: 0, nom, termes: [], alternatives: [], marque: '', etat: 'inconnu' },
  ...{ quantite: grammes, unite: 'g', grammes, origine: 'donnee' },
  ...more,
});

/**
 * L'aliment de chaque ingrédient, cru comme son poids. Pour « pâtes », sèches, la recherche préfère les cuites : 500 g y compteraient deux
 * fois et demie moins. La table des ingrédients rend le cru ; si elle ne connaît pas l'aliment, il se cherche de nouveau, cru.
 */
async function foodsOf(asked: readonly AiLine[], { ask, db, foods, tables, signal }: LinkTools): Promise<(number | null)[]> {
  const cooked = ({ etat }: AiLine) => etat === 'cuit' || etat === 'frit';
  const items = new Map(foods.map(({ item }) => [item.id, item]));
  const lines = [...asked];
  const matches = await matchFoods(db, lines, foods);
  for (const [i, line] of asked.entries()) {
    const { foodId } = matches[i]!;
    const item = foodId === null ? undefined : items.get(foodId);
    if (cooked(line) || item?.source !== 'ciqual' || stateOf(item.label) !== 'cuit' || (await rawFood(db, item.id, tables)) !== null) continue;
    lines[i] = { ...line, etat: 'cru' };
    matches[i] = (await matchFoods(db, [lines[i]], foods))[0]!;
  }
  const chosen = await chooseFoods(lines, matches, (text) => ask('choice', { text }, signal));
  return Promise.all(chosen.map(async (id, i) => (id === null || cooked(asked[i]!) ? id : ((await rawFood(db, id, tables)) ?? id))));
}
