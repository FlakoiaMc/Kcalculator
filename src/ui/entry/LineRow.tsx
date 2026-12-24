import { weightToConfirm } from '../../core/review.ts';
import { entryView, setQuantity, type LineView } from '../../db/journal.ts';
import { foodMenu } from '../add/foodMenu.ts';
import type { Macro } from '../kit/index.ts';
import { write } from '../live.ts';
import { push, type MenuAction } from '../nav.ts';
import { correctKcal } from './correct.ts';
import { FindFood } from './FindFood.tsx';
import type { ChangeQuantity } from './LineEditor.tsx';
import { QuantityRow, type LineBadge, type LineCard } from './QuantityRow.tsx';

interface LineRowProps {
  line: LineView;
  /** Sa fiche, si elle existe encore. */
  card: LineCard;
  open: boolean;
  /** Quantités de l'IA pas encore relues (I9). */
  review: boolean;
  /** L'une des deux plus caloriques. */
  first: boolean;
  /** À la place des calories, ses grammes de cette macro (J21). */
  macro: Macro | undefined;
  onToggle: () => void;
  onChangeFood: () => void;
  onDelete: () => void;
}

/** La ligne d'une entrée. */
export function LineRow({ line, card, open, review, first, macro, onToggle, onChangeFood, onDelete }: LineRowProps) {
  const { id, entry_id, barcode } = line;
  const pending = barcode !== null && line.food_id === null;
  const badges: LineBadge[] = [];
  if (review && first) badges.push(["À vérifier d'abord"]);
  if (review && line.origin === 'assumed') badges.push(['supposé']);
  if (review && weightToConfirm(line)) badges.push(['poids à confirmer', 'warning']);
  const create: MenuAction = {
    label: 'Créer la fiche',
    icon: 'plus',
    run: () => push({ name: 'food', barcode: barcode!, lineId: id }),
  };
  const setNext: ChangeQuantity = (next) =>
    write(async (db) => {
      const now = (await entryView(db, entry_id))?.lines.find((other) => other.id === id);
      if (now) await setQuantity(db, id, next(now));
    });
  return (
    <QuantityRow
      line={line}
      card={card}
      open={open}
      badges={badges}
      macro={macro}
      find={<FindFood line={line} />}
      menu={[
        ...(pending ? [create] : []),
        { label: "Changer l'aliment", icon: 'edit', run: onChangeFood },
        ...(card ? foodMenu(card.food, id) : []),
      ]}
      onToggle={onToggle}
      onQuantity={setNext}
      onCorrect={(kcal) => card && void correctKcal(card, id, kcal)}
      onDelete={onDelete}
    />
  );
}
