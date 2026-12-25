import { doubtOf, type Doubt } from '../../core/foodForm.ts';
import { noFood } from '../../core/review.ts';
import type { EntryLine, Food, FoodUnit } from '../../core/types.ts';
import type { IconName } from '../kit/index.ts';

/** Une fiche et ses mesures. null : elle n'existe plus. */
export type LineCard = { food: Food; units: FoodUnit[] } | null;
export type LineBadge = [text: string, icon?: IconName];

interface Signs {
  /** Rien ne dit encore ce que c'est : de quoi lui donner un aliment. */
  missing: boolean;
  doubt: Doubt | null;
  /** Ce que la ligne dit toute seule, de l'œil et de la voix. */
  badges: LineBadge[];
}

/** Ce qu'une ligne a d'incomplet ou de douteux (P5, P8, I11). */
export function signsOf(line: Omit<EntryLine, 'entry_id' | 'position' | 'origin'>, card: LineCard, online: boolean): Signs {
  // Les valeurs figées de la ligne, pas celles de la fiche : corrigée ailleurs, elle ne change pas ce repas (P6).
  const doubt = card && doubtOf({ ...card.food, ...line });
  // Un code pas encore trouvé (P8) manque d'aliment tout autant : rien ne dit que le réseau le connaîtra.
  const waiting = line.barcode !== null && line.food_id === null;
  const missing = noFood(line) || waiting;
  const badge: LineBadge | null =
    waiting && !online ? ['valeurs à venir', 'clock'] : missing ? ['à compléter'] : doubt ? ['valeurs douteuses', 'warning'] : null;
  return { missing, doubt, badges: badge ? [badge] : [] };
}
