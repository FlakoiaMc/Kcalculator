import type { ReactNode } from 'react';
import { emojiOf } from '../../core/emoji.ts';
import { doubtOf } from '../../core/foodForm.ts';
import { fmt, fmtGrams, fmtKcal, plural } from '../../core/format.ts';
import { fmtQuantity, spokenLine } from '../../core/measure.ts';
import { round } from '../../core/numbers.ts';
import { noFood } from '../../core/review.ts';
import { stateOf } from '../../core/search.ts';
import type { EntryLine, Food, FoodUnit, Values } from '../../core/types.ts';
import { Badge, MacroDot, MACROS, Row, StateTag, type IconName, type Macro } from '../kit/index.ts';
import { shortName } from '../add/results.ts';
import type { MenuAction } from '../nav.ts';
import { Doubt } from './Doubt.tsx';
import styles from './Entry.module.css';
import { LineEditor, type ChangeQuantity } from './LineEditor.tsx';
import { useOnline } from './online.ts';

/** Une fiche et ses mesures. null : elle n'existe plus. */
export type LineCard = { food: Food; units: FoodUnit[] } | null;
export type LineBadge = [text: string, icon?: IconName];

interface QuantityRowProps {
  line: Omit<EntryLine, 'entry_id' | 'position' | 'origin'> & { amounts: Values };
  card: LineCard;
  open: boolean;
  /** Avant ceux que la ligne se donne toute seule. */
  badges?: readonly LineBadge[];
  /** À la place des calories, ses grammes de cette macro (J21). */
  macro?: Macro | undefined;
  /** De quoi donner un aliment à une ligne qui n'en a pas. */
  find: ReactNode;
  menu: readonly MenuAction[];
  onToggle: () => void;
  onQuantity: ChangeQuantity;
  onCorrect: (kcal: number) => void;
  onDelete: () => void;
}

/** « 42 grammes de glucides » : ce que VoiceOver ajoute quand une macro est choisie (J21). */
const spokenPart = (macro: Macro, grams: number | null) => {
  const name = MACROS.find(({ key }) => key === macro)!.label.toLowerCase();
  return `${grams === null ? 'nombre inconnu de grammes' : `${fmt(grams)} ${plural(round(grams), 'gramme')}`} de ${name}`;
};

/** Un aliment et sa quantité, dans une entrée ou dans une recette ; ouverte, son éditeur est dessous (J12). */
export function QuantityRow(props: QuantityRowProps) {
  const { line, card, open, macro, find, menu, onToggle, onQuantity, onCorrect, onDelete } = props;
  const { name, basis, amounts } = line;
  const state = stateOf(name);
  const [short, rest] = shortName(name, state);
  // Les valeurs figées de la ligne, pas celles de la fiche : corrigée ailleurs, elle ne change pas ce repas (P6).
  const doubt = card && doubtOf({ ...card.food, ...line });
  // Un code pas encore trouvé (P8) manque d'aliment tout autant : rien ne dit que le réseau le connaîtra.
  const waiting = line.barcode !== null && line.food_id === null;
  const missing = noFood(line) || waiting;
  const online = useOnline();
  const badges = [...(props.badges ?? [])];
  if (waiting && !online) badges.push(['valeurs à venir', 'clock']);
  else if (missing) badges.push(['à compléter']);
  else if (doubt) badges.push(['valeurs douteuses', 'warning']);
  return (
    <Row
      leading={
        <span className={styles.emoji} aria-hidden="true">
          {emojiOf(name) ?? '🍽️'}
        </span>
      }
      title={name}
      tags={
        <span className={styles.shown}>
          {short} <StateTag state={state} />
          {badges.map(([text, icon]) => (
            <span key={text} className={styles.badge}>
              {' '}
              <Badge {...(icon && { icon })}>{text}</Badge>
            </span>
          ))}
        </span>
      }
      detail={
        <>
          <span>{fmtQuantity(line, basis)}</span>
          {rest && <span> {rest}</span>}
        </>
      }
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
      menu={menu}
      onDelete={onDelete}
    >
      {(open || missing) && (
        <div className={styles.editor}>
          {missing && find}
          {open && doubt && <Doubt doubt={doubt} onCorrect={onCorrect} />}
          {/* Une fiche qui se compte autrement qu'à la saisie ne prête plus ses mesures. */}
          {open && <LineEditor line={line} units={card?.food.basis === basis ? card.units : []} onQuantity={onQuantity} />}
        </div>
      )}
    </Row>
  );
}
