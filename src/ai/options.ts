/** Ce que l'utilisateur règle dans l'usage de Claude (I17, I18) : app_state 'ai.use'. Une photo, elle, passe toujours par Claude. */
export interface AiUse {
  /** Une phrase, tapée ou dictée, est analysée par Claude ; sinon l'appli la lit elle-même, sans réseau (A16). */
  text: boolean;
  /** Une seconde lecture vérifie les aliments et les poids d'une photo (I18). */
  check: boolean;
}

export const AI_USE = 'ai.use';
export const aiUseFrom = (stored: Partial<AiUse> | undefined): AiUse => ({ text: true, check: true, ...stored });
