import type { ReactNode } from 'react';
import { fmtKcal } from '../../core/format.ts';
import { fmtQuantity, spokenLine } from '../../core/measure.ts';
import { stateOf } from '../../core/search.ts';
import type { EntryLine, Values } from '../../core/types.ts';
import { Badge, Row, StateTag } from '../kit/index.ts';
import { shortName } from '../add/results.ts';
import { useLibrary } from '../library.ts';
import type { MenuAction } from '../nav.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { picturedOf } from '../recipe/pictured.ts';
import { Doubt } from './Doubt.tsx';
import styles from './Entry.module.css';
import { LineEditor, type ChangeQuantity } from './LineEditor.tsx';
import { useOnline } from './online.ts';
import { signsOf, type LineBadge, type LineCard } from './signs.ts';

export type { LineBadge, LineCard };

interface QuantityRowProps {
  line: Omit<EntryLine, 'entry_id' | 'position' | 'origin'> & { amounts: Values };
  card: LineCard;
  open: boolean;
  /** Avant ceux que la ligne se donne toute seule. */
  badges?: readonly LineBadge[];
  /** De quoi donner un aliment à une ligne qui n'en a pas. */
  find: ReactNode;
  menu: readonly MenuAction[];
  onToggle: () => void;
  onQuantity: ChangeQuantity;
  onCorrect: (kcal: number) => void;
  onDelete: () => void;
}

/** Un aliment et sa quantité, dans une recette ou celle d'un lien ; ouverte, son éditeur est dessous (J12). Dans un repas : LineRow. */
export function QuantityRow(props: QuantityRowProps) {
  const { line, card, open, find, menu, onToggle, onQuantity, onCorrect, onDelete } = props;
  const { name, basis, amounts } = line;
  const state = stateOf(name);
  const [short, rest] = shortName(name, state);
  const { missing, doubt, badges: own } = signsOf(line, card, useOnline());
  const { tables } = useLibrary();
  const badges = [...(props.badges ?? []), ...own];
  return (
    <Row
      leading={
        <span className={styles.emoji}>
          <FoodPicture food={picturedOf(tables, name, card?.food)} size={36} />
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
      value={fmtKcal(amounts.kcal)}
      spoken={[spokenLine(name, line, basis, amounts.kcal), ...badges.map(([text]) => text)].join(', ')}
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
