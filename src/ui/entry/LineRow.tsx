import { useRef } from 'react';
import { flushSync } from 'react-dom';
import { fmt, fmtGrams, fmtKcal, plural } from '../../core/format.ts';
import { counterOf, countText, spokenLine, type Counter } from '../../core/measure.ts';
import { round } from '../../core/numbers.ts';
import { PER_100, per100 } from '../../core/portion.ts';
import { weightToConfirm } from '../../core/review.ts';
import { entryView, setPer100, setQuantity, type LineView } from '../../db/journal.ts';
import { foodMenu } from '../add/foodMenu.ts';
import { Badge, IconButton, MacroDot, MACROS, Row, useEcho, type Macro } from '../kit/index.ts';
import { useLibrary } from '../library.ts';
import { write } from '../live.ts';
import { push, type MenuAction } from '../nav.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { picturedOf } from '../recipe/pictured.ts';
import { correctKcal } from './correct.ts';
import { Doubt } from './Doubt.tsx';
import styles from './Entry.module.css';
import { FindFood } from './FindFood.tsx';
import { LineEditor, type ChangeQuantity } from './LineEditor.tsx';
import { lineName, weightText } from './lineName.ts';
import meal from './Meal.module.css';
import { useOnline } from './online.ts';
import { signsOf, type LineBadge, type LineCard } from './signs.ts';

interface LineRowProps {
  /** Dans ma part (J3). */
  line: LineView;
  /** Le repas se lit pour 100 g (J36) : ce que pèse ma part ; null : il se lit dans ma part. */
  part: number | null;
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
  /** Sans effet si une autre ligne s'est ouverte entre-temps. */
  onClose: () => void;
  onChangeFood: () => void;
  onDelete: () => void;
}

/** Ce qu'un aliment a à dire dans une entrée pas encore relue (I8, I9). */
export function reviewBadges(line: LineView, first: boolean): LineBadge[] {
  const badges: LineBadge[] = [];
  if (first) badges.push(["À vérifier d'abord"]);
  if (line.origin === 'assumed') badges.push(['supposé']);
  if (weightToConfirm(line)) badges.push(['poids à confirmer', 'warning']);
  return badges;
}

/** Les actions d'une ligne : « Changer l'aliment », puis celles de sa fiche. */
export function lineMenu({ id, barcode, food_id }: LineView, card: LineCard, onChangeFood: () => void): MenuAction[] {
  const create: MenuAction = {
    label: 'Créer la fiche',
    icon: 'plus',
    run: () => push({ name: 'food', barcode: barcode!, lineId: id }),
  };
  return [
    ...(barcode !== null && food_id === null ? [create] : []),
    { label: "Changer l'aliment", icon: 'edit', run: onChangeFood },
    ...(card ? foodMenu(card.food, id) : []),
  ];
}

/** « 42 grammes de glucides » : ce que VoiceOver ajoute quand une macro est choisie (J21). */
const spokenPart = (macro: Macro, grams: number | null) => {
  const name = MACROS.find(({ key }) => key === macro)!.label.toLowerCase();
  return `${grams === null ? 'nombre inconnu de grammes' : `${fmt(grams)} ${plural(round(grams), 'gramme')}`} de ${name}`;
};

/** Écrit la quantité d'une ligne, dans ma part ou pour 100 g, d'après celle de la base. */
export const quantityWriter = ({ id, entry_id }: Pick<LineView, 'id' | 'entry_id'>, for100 = false): ChangeQuantity => (next) =>
  write(async (db) => {
    const view = await entryView(db, entry_id);
    const now = view?.lines.find((line) => line.id === id);
    if (!now) return;
    if (!for100) await setQuantity(db, id, next(now));
    else if (view!.grams !== null) await setPer100(db, id, next(per100(now, view!.grams)).quantity);
  });

/** Un aliment du repas (J35) : son image, son nom, ses calories, − 72 g +. Toucher son image ouvre son menu ; ouverte, la rangée le montre. */
export function LineRow(props: LineRowProps) {
  const { line, part, card, open, review, first, macro, onToggle, onClose, onChangeFood, onDelete } = props;
  const { id, name } = line;
  const { missing, doubt, badges: own } = signsOf(line, card, useOnline());
  const badges = [...(review ? reviewBadges(line, first) : []), ...own];
  const { tables } = useLibrary();
  const [short, rest] = lineName(name);
  const shown = part === null ? line : per100(line, part);
  const { basis, amounts } = shown;
  const counter = part === null ? counterOf({ label: line.unit_label, amount: line.unit_amount }) : PER_100;
  const onQuantity = quantityWriter(line, part !== null);
  const counted = shown.unit_label !== basis && basis !== 'piece'; // « 2 × œuf sans coquille » : la rangée n'en dit que le poids
  return (
    <Row
      leading={
        <span className={meal.food}>
          <FoodPicture food={picturedOf(tables, name, card?.food)} size={40} />
        </span>
      }
      title={name}
      tags={
        <span className={meal.short}>
          {short}
          {badges.map(([text, icon]) => (
            <span key={text}>
              {' '}
              <Badge {...(icon && { icon })}>{text}</Badge>
            </span>
          ))}
        </span>
      }
      detail={
        <span className={meal.facts}>
          {macro ? (
            <span className={styles.part}>
              <MacroDot macro={macro} />
              {fmtGrams(amounts[macro])}
            </span>
          ) : (
            fmtKcal(amounts.kcal)
          )}
          {counted && ` · ${countText(shown)}`}
          {rest && ` · ${rest}`}
        </span>
      }
      trailing={<Amount line={shown} open={open} counter={counter} onQuantity={onQuantity} onToggle={onToggle} />}
      spoken={[
        spokenLine(name, shown, basis, amounts.kcal),
        macro && spokenPart(macro, amounts[macro]),
        ...badges.map(([text]) => text),
      ].filter(Boolean).join(', ')}
      onPress={onToggle}
      menu={lineMenu(line, card, onChangeFood)}
      onDelete={onDelete}
    >
      {(open || missing) && (
        <div className={styles.editor}>
          {missing && <FindFood line={line} />}
          {open && doubt && <Doubt doubt={doubt} onCorrect={(kcal) => card && void correctKcal(card, id, kcal)} />}
          {/* Une fiche qui se compte autrement qu'à la saisie ne prête plus ses mesures. */}
          {open && (
            <LineEditor
              key={part === null ? 'part' : 'per100'}
              line={shown}
              units={part === null && card?.food.basis === basis ? card.units : []}
              counter={counter}
              onQuantity={onQuantity}
              onTyped={onClose}
            />
          )}
        </div>
      )}
    </Row>
  );
}

interface AmountProps {
  line: LineView;
  open: boolean;
  counter: Counter;
  onQuantity: ChangeQuantity;
  onToggle: () => void;
}

/** − 72 g + : les touchers rapides s'ajoutent, sans attendre la base. La quantité touchée ouvre l'éditeur, prête à être tapée. */
function Amount({ line, open, counter, onQuantity, onToggle }: AmountProps) {
  const place = useRef<HTMLDivElement>(null);
  const [quantity, change] = useEcho(line.quantity, (next: number) =>
    onQuantity(() => ({ quantity: next, unit_label: line.unit_label, unit_amount: line.unit_amount })),
  );
  const text = weightText({ ...line, quantity });
  const button = (label: string, icon: 'minus' | 'plus', direction: 1 | -1) => {
    const next = counter.step(quantity, direction);
    return <IconButton label={label} icon={icon} tone="fill" disabled={next === null} onPress={() => next !== null && change(next)} />;
  };
  const edit = () => {
    flushSync(onToggle);
    if (!open) place.current!.closest('li')!.querySelector<HTMLInputElement>('input:not([type=radio])')?.focus(); // dans le geste, sinon iOS n'ouvre pas le clavier
  };
  return (
    <div ref={place} role="group" aria-label={`Quantité de ${line.name}`} className={meal.amount} data-open={open || undefined}>
      {!open && button('Moins', 'minus', -1)}
      <button type="button" className={meal.quantity} aria-expanded={open} aria-label={`${text}, modifier`} onClick={edit}>
        {text}
      </button>
      {!open && button('Plus', 'plus', 1)}
    </div>
  );
}
