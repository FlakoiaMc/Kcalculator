/** Claude simulé, commun aux essais de l'étape 4 : aucun essai n'appelle la vraie API. */
import type { Page } from '@playwright/test';
import type { AiAnalysis, AiLine } from '../src/core/ai.ts';

export interface ClaudeCall {
  usage: 'analyse' | 'relecture' | 'choix' | 'etiquette' | 'autre';
  model: string;
  /** Les blocs de texte du message, l'un après l'autre. */
  text: string;
  /** Taille de l'image envoyée, en caractères base64 ; 0 sans image. */
  photo: number;
  body: Record<string, unknown>;
}

/** Un refus de l'API : statut, message, en-têtes. */
export interface ClaudeFailure {
  status: number;
  message?: string;
  type?: string;
  headers?: Record<string, string>;
}

/** Le JSON que Claude rendrait, ou un refus, ou `raw` : la réponse entière (stop_reason inattendu, texte coupé…). */
type Reply = object | { fail: ClaudeFailure } | { raw: object };

/**
 * Répond à chaque appel par `reply` et rend la liste des appels reçus. À poser avant openApp. Avec une clé d'essai par défaut.
 *   const calls = await fakeClaude(page, () => meal({ nom: 'riz blanc', grammes: 150 }));
 * La relecture d'une photo (I18) confirme d'elle-même la première lecture. Avec `check`, `reply` la reçoit aussi.
 */
export async function fakeClaude(
  page: Page,
  reply: (call: ClaudeCall, index: number) => Reply | Promise<Reply>,
  { key = 'sk-ant-essai', check = false }: { key?: string | null; check?: boolean } = {},
): Promise<ClaudeCall[]> {
  const calls: ClaudeCall[] = [];
  /** La dernière analyse rendue : la file n'en traite qu'une à la fois. */
  let last: AiAnalysis | undefined;
  if (key) await page.addInitScript((key) => localStorage.setItem('kcal.key', key), key);
  await page.route('https://api.anthropic.com/v1/messages', async (route) => {
    const body = route.request().postDataJSON() as { model: string; system?: string; messages: { content: unknown }[] };
    const content = body.messages[0]!.content;
    const blocks = (typeof content === 'string' ? [{ type: 'text', text: content }] : content) as {
      type: string;
      text?: string;
      source?: { data: string };
    }[];
    const system = body.system ?? '';
    const call: ClaudeCall = {
      usage: /noter un repas/.test(system) ? 'analyse' : /vérifies l'analyse/.test(system) ? 'relecture' : /associes des aliments/.test(system) ? 'choix' : /tableau nutritionnel/.test(system) ? 'etiquette' : 'autre',
      model: body.model,
      text: blocks.map(({ text }) => text ?? '').join(''),
      photo: blocks.find(({ type }) => type === 'image')?.source?.data.length ?? 0,
      body,
    };
    calls.push(call);
    // Son rang ne compte pas les relectures confirmées d'office : `reply` n'a pas à les connaître.
    const confirmed = call.usage === 'relecture' && !check && last;
    const rank = calls.filter(({ usage }) => check || usage !== 'relecture').length - 1;
    const answer = confirmed ? { ...confirmed, lignes: confirmed.lignes.map((line, i) => ({ ...line, ligne: i + 1 })) } : await reply(call, rank);
    if (call.usage === 'analyse' && 'lignes' in answer) last = answer as AiAnalysis;
    const headers = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' };
    if ('fail' in answer) {
      const { status, message = 'refusé', type = 'api_error', headers: more } = answer.fail as ClaudeFailure;
      return route.fulfill({ status, headers: { ...headers, ...more }, json: { type: 'error', error: { type, message } } });
    }
    const message = {
      ...{ id: 'msg_essai', type: 'message', role: 'assistant', model: body.model },
      content: [{ type: 'text', text: JSON.stringify(answer) }],
      ...{ stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } },
    };
    return route.fulfill({ status: 200, headers, json: 'raw' in answer ? { ...message, ...(answer.raw as object) } : message });
  });
  return calls;
}

/**
 * Un réseau sans débit : les appels à Claude tombent jusqu'à ce qu'on appelle la fonction rendue. À poser après fakeClaude.
 * L'iPhone se croit en ligne, donc une phrase part bien chez Claude ; sans réseau du tout, elle se lit sur place (I17).
 */
export async function lostNetwork(page: Page): Promise<() => Promise<void>> {
  let lost = true;
  await page.route('https://api.anthropic.com/v1/messages', (route) => (lost ? route.abort('internetdisconnected') : route.fallback()));
  return async () => {
    lost = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
  };
}

/** Une analyse réussie : `meal({ nom: 'riz blanc', grammes: 150 }, { nom: 'œuf', quantite: 2, unite: 'piece', grammes: 110 })`. */
export function meal(...lines: (Partial<AiLine> & { nom: string })[]): AiAnalysis {
  return {
    ...{ statut: 'ok', message: '', nom_entree: lines.map(({ nom }) => nom).join(', ') },
    lignes: lines.map((line) => ({
      ...{ ligne: 0, termes: [], alternatives: [], marque: '', etat: 'inconnu', unite: 'g', grammes: 100, origine: 'vue' },
      quantite: line.grammes ?? 100,
      ...line,
    })),
  };
}

/** Une analyse qui n'a rien trouvé. */
export const nothing = (statut: 'aucun_aliment' | 'illisible', message: string): AiAnalysis => ({ statut, message, nom_entree: '', lignes: [] });
