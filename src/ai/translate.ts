/** Les étapes d'une recette, traduites une fois et rangées à côté d'elle (R14, I21). */
import { keepSteps } from '../recipes/steps.ts';
import { readSteps } from './answers.ts';
import { AiError, ask } from './client.ts';

const running = new Map<string, Promise<string[]>>();

/** Quitter la fiche ne l'arrête pas : payée, elle se range. Demandée deux fois, elle ne part qu'une. Lève AiError ou AnswerError. */
export function translateSteps(id: string, english: string): Promise<string[]> {
  const known = running.get(id);
  if (known) return known;
  const job = translate(id, english).finally(() => running.delete(id));
  running.set(id, job);
  return job;
}

async function translate(id: string, english: string): Promise<string[]> {
  const { etapes } = readSteps((await ask('translation', { text: english })).json);
  if (!etapes.length) throw new AiError('bad_answer');
  await keepSteps(id, english, etapes);
  return etapes;
}

/** Pourquoi l'anglais reste. */
export const translationText = (error: unknown): string =>
  error instanceof AiError && error.reason !== 'refused' && error.reason !== 'bad_answer' ? error.message : "La traduction n'a pas abouti.";
