/** Ce que l'IA rend, sous les noms des schémas de doc/specs/reference/ia. Aucune logique ici : src/ai/answers.ts contrôle. */

/** Une ligne d'analyse : un aliment et un poids, jamais de calories (règle 1). */
export interface AiLine {
  /** En correction, le numéro de la ligne actuelle gardée ou remplacée ; sinon 0. */
  ligne: number;
  nom: string;
  termes: string[];
  alternatives: string[];
  marque: string;
  etat: 'cru' | 'cuit' | 'frit' | 'sec' | 'liquide' | 'inconnu';
  quantite: number;
  unite: 'g' | 'ml' | 'piece' | 'tranche' | 'cuillere_a_soupe' | 'cuillere_a_cafe' | 'verre' | 'bol' | 'poignee';
  grammes: number;
  origine: 'donnee' | 'vue' | 'supposee';
}

export interface AiAnalysis {
  statut: 'ok' | 'aucun_aliment' | 'illisible';
  message: string;
  nom_entree: string;
  lignes: AiLine[];
}

export interface AiChoice {
  choix: { ligne: number; candidat: number }[];
}

/** Une étiquette recopiée : la seule réponse qui porte des calories. */
export interface AiLabel {
  statut: 'ok' | 'illisible';
  nom: string;
  marque: string;
  base: '100g' | '100ml';
  kcal: number | null;
  kj: number | null;
  proteines: number | null;
  glucides: number | null;
  lipides: number | null;
  sucres: number | null;
  fibres: number | null;
  sel: number | null;
}
