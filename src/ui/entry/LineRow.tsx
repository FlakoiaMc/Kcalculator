import { doubtOf } from '../../core/foodForm.ts';
import { fmtKcal } from '../../core/format.ts';
import { fmtQuantity, spokenLine } from '../../core/measure.ts';
import { stateOf } from '../../core/search.ts';
import type { Food, FoodUnit } from '../../core/types.ts';
import type { LineView } from '../../db/journal.ts';
import { foodMenu } from '../add/foodMenu.ts';
import { Badge, Row, StateTag } from '../kit/index.ts';
import { push, type MenuAction } from '../nav.ts';
import { correctKcal } from './correct.ts';
import { Doubt } from './Doubt.tsx';
import styles from './Entry.module.css';
import { LineEditor } from './LineEditor.tsx';

interface LineRowProps {
  line: LineView;
  /** Sa fiche, si elle existe encore. */
  card: { food: Food; units: FoodUnit[] } | null;
  open: boolean;
  onToggle: () => void;
  onChangeFood: () => void;
  onDelete: () => void;
}

export function LineRow({ line, card, open, onToggle, onChangeFood, onDelete }: LineRowProps) {
  const { name, basis, amounts, barcode } = line;
  const pending = barcode !== null && line.food_id === null;
  // Les valeurs figées de la ligne, pas celles de la fiche : corrigée ailleurs, elle ne change pas ce repas (P6).
  const doubt = card && doubtOf({ ...card.food, ...line });
  const badge = pending ? 'valeurs à venir' : doubt && 'valeurs douteuses';
  const create: MenuAction = {
    label: 'Créer la fiche',
    icon: 'plus',
    run: () => push({ name: 'food', barcode: barcode!, lineId: line.id }),
  };
  return (
    <Row
      title={name}
      tags={
        <>
          <StateTag state={stateOf(name)} />
          {badge && (
            <span className={styles.badge}>
              {' '}
              <Badge icon={pending ? 'clock' : 'warning'}>{badge}</Badge>
            </span>
          )}
        </>
      }
      detail={fmtQuantity(line, basis)}
      value={fmtKcal(amounts.kcal)}
      spoken={[spokenLine(name, line, basis, amounts.kcal), badge].filter(Boolean).join(', ')}
      onPress={onToggle}
      menu={[
        ...(pending ? [create] : []),
        { label: "Changer l'aliment", icon: 'edit', run: onChangeFood },
        ...(card ? foodMenu(card.food, line.id) : []),
      ]}
      onDelete={onDelete}
    >
      {open && (
        <div className={styles.editor}>
          {doubt && <Doubt doubt={doubt} onCorrect={(kcal) => void correctKcal(card, line.id, kcal)} />}
          {/* Une fiche qui se compte autrement qu'à la saisie ne prête plus ses mesures. */}
          <LineEditor line={line} units={card?.food.basis === basis ? card.units : []} />
        </div>
      )}
    </Row>
  );
}
