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

/** Un frigo photographié (I20) : ce qu'on y voit et où, jamais un poids ni des calories. */
export interface AiFridge {
  statut: 'ok' | 'aucun_aliment' | 'illisible';
  message: string;
  aliments: (Pick<AiLine, 'nom' | 'termes' | 'alternatives' | 'marque'> & {
    /** À partir de 1. */
    photo: number;
    /** En pixels de la photo envoyée ; frames.ts la borne. */
    boite: { x1: number; y1: number; x2: number; y2: number };
  })[];
}

/** Les étapes d'une recette, traduites (I21). Vide : l'anglais reste. */
export interface AiSteps {
  etapes: string[];
}

/** Une recette lue sur une page (I22), en grammes crus pour toute la recette. */
export interface AiLink {
  statut: 'ok' | 'pas_de_recette' | 'illisible';
  message: string;
  titre: string;
  portions: number;
  portions_estimees: boolean;
  /** 0 : la page ne le dit pas. */
  minutes: number;
  ingredients: (Pick<AiLine, 'nom' | 'termes' | 'etat' | 'grammes'> & { quantite: string })[];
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
