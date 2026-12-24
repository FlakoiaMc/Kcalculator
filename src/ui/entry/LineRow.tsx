import { doubtOf } from '../../core/foodForm.ts';
import { fmt, fmtGrams, fmtKcal, plural } from '../../core/format.ts';
import { fmtQuantity, spokenLine } from '../../core/measure.ts';
import { round } from '../../core/numbers.ts';
import { noFood, weightToConfirm } from '../../core/review.ts';
import { stateOf } from '../../core/search.ts';
import type { Food, FoodUnit } from '../../core/types.ts';
import type { LineView } from '../../db/journal.ts';
import { foodMenu } from '../add/foodMenu.ts';
import { Badge, MacroDot, MACROS, Row, StateTag, type IconName, type Macro } from '../kit/index.ts';
import { push, type MenuAction } from '../nav.ts';
import { correctKcal } from './correct.ts';
import { Doubt } from './Doubt.tsx';
import styles from './Entry.module.css';
import { FindFood } from './FindFood.tsx';
import { LineEditor } from './LineEditor.tsx';

interface LineRowProps {
  line: LineView;
  /** Sa fiche, si elle existe encore. */
  card: { food: Food; units: FoodUnit[] } | null;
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

/** « 42 grammes de glucides » : ce que VoiceOver ajoute quand une macro est choisie (J21). */
const spokenPart = (macro: Macro, grams: number | null) => {
  const name = MACROS.find(({ key }) => key === macro)!.label.toLowerCase();
  return `${grams === null ? 'nombre inconnu de grammes' : `${fmt(grams)} ${plural(round(grams), 'gramme')}`} de ${name}`;
};

export function LineRow({ line, card, open, review, first, macro, onToggle, onChangeFood, onDelete }: LineRowProps) {
  const { name, basis, amounts, barcode } = line;
  const pending = barcode !== null && line.food_id === null;
  // Les valeurs figées de la ligne, pas celles de la fiche : corrigée ailleurs, elle ne change pas ce repas (P6).
  const doubt = card && doubtOf({ ...card.food, ...line });
  const missing = noFood(line);
  const badges: [text: string, icon?: IconName][] = [];
  if (review && first) badges.push(["À vérifier d'abord"]);
  if (review && line.origin === 'assumed') badges.push(['supposé']);
  if (review && weightToConfirm(line)) badges.push(['poids à confirmer', 'warning']);
  if (pending) badges.push(['valeurs à venir', 'clock']);
  else if (missing) badges.push(['à compléter']);
  else if (doubt) badges.push(['valeurs douteuses', 'warning']);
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
          {badges.map(([text, icon]) => (
            <span key={text} className={styles.badge}>
              {' '}
              <Badge {...(icon && { icon })}>{text}</Badge>
            </span>
          ))}
        </>
      }
      detail={fmtQuantity(line, basis)}
      value={
        macro ? (
          <span className={styles.part}>
            <MacroDot macro={macro} />
            {fmtGrams(amounts[macro])}
          </span>
        ) : (
          fmtKcal(amounts.kcal)
        )
      }
      spoken={[
        spokenLine(name, line, basis, amounts.kcal),
        macro && spokenPart(macro, amounts[macro]),
        ...badges.map(([text]) => text),
      ].filter(Boolean).join(', ')}
      onPress={onToggle}
      menu={[
        ...(pending ? [create] : []),
        { label: "Changer l'aliment", icon: 'edit', run: onChangeFood },
        ...(card ? foodMenu(card.food, line.id) : []),
      ]}
      onDelete={onDelete}
    >
      {(open || missing) && (
        <div className={styles.editor}>
          {missing && <FindFood line={line} />}
          {open && doubt && <Doubt doubt={doubt} onCorrect={(kcal) => void correctKcal(card, line.id, kcal)} />}
          {/* Une fiche qui se compte autrement qu'à la saisie ne prête plus ses mesures. */}
          {open && <LineEditor line={line} units={card?.food.basis === basis ? card.units : []} />}
        </div>
      )}
    </Row>
  );
}
