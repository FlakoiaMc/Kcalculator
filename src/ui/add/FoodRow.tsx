import type { ReactNode } from 'react';
import { cx, IconButton, List, pastelStyle, Row, StateTag, type IconName, type Pastel } from '../kit/index.ts';
import { openSheet, type MenuAction } from '../nav.ts';
import { useLongPress } from '../kit/useLongPress.ts';
import styles from './FoodRow.module.css';
import { shortName } from './results.ts';
import { FoodThumb, pastelFor } from './Thumb.tsx';

interface FoodRowProps {
  /** En entier : l'écran le coupe (shortName), VoiceOver le dit d'un trait. */
  name: string;
  /** Le nom d'un plat, lui, ne se coupe pas : « Saumon au four, fenouil et tomates ». */
  whole?: boolean;
  state?: 'cru' | 'cuit' | null;
  /** « valeurs douteuses ». */
  tags?: ReactNode;
  /** Dessous, discret : sa marque, « Hier midi », « 8 aliments ». */
  brand?: ReactNode;
  /** Ce que vaut la fiche : « 155 kcal pour 100 g ». À l'écran, à la place de la marque (A11). */
  per?: string;
  /** Le + ajoute justement 100 g : une seule fois à l'écran suffit. */
  same?: boolean;
  /** Ce qu'ajoute le + : « 1 bol · 180 g », et ses calories. */
  quantity?: ReactNode;
  kcal?: string | false;
  /** Son image, dans une tuile de 54 px, ou de 88 ; sinon, son dessin. */
  picture?: ReactNode;
  pastel?: Pastel;
  /** Une réponse à une recherche se voit en grand, comme sur la maquette Ajouter-plat. */
  big?: boolean;
  /** Tout en bas de la carte : les aliments d'un plat. */
  foot?: ReactNode;
  onPress: () => void;
  /** Le + ; absent quand on change l'aliment d'une ligne. */
  onAdd?: false | (() => void);
  menu?: readonly MenuAction[];
  children?: ReactNode;
}

/** Des résultats, chacun sur sa carte : un filet en ferait un tableau. `label` : ce qu'ils sont, pour VoiceOver. */
export function FoodList({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul className={styles.list} aria-label={label}>
      {children}
    </ul>
  );
}

/** Un résultat : son image, son nom court, ce qu'ajoute son + (A11). Dans une FoodList. */
export function FoodRow(props: FoodRowProps) {
  const { name, whole, state, tags, brand, per, same, quantity, kcal, pastel = pastelFor(name), big, foot, onPress, onAdd, menu, children } = props;
  const [short, rest] = whole ? [name] : shortName(name, state);
  const cut = short !== name;
  const openMenu = () => openSheet({ name: 'menu', title: name, actions: menu! });
  const longPress = useLongPress(menu && openMenu);
  const quiet = same || (!!brand && !!quantity); // dit par VoiceOver seulement
  return (
    <li className={cx(styles.row, big && styles.big)}>
      <div className={styles.line}>
        <button type="button" className={styles.main} onClick={onPress} {...longPress}>
          <span className={styles.tile} style={pastelStyle(pastel)} aria-hidden="true" data-decor>
            {props.picture ?? <FoodThumb name={name} big={big} />}
          </span>
          <span className={styles.body}>
            <span className={styles.head}>
              {/* Coupé pour l'œil seulement : VoiceOver lit le nom d'un trait. */}
              {cut && <span className={styles.spoken}>{name}</span>}
              <span className={styles.name} aria-hidden={cut ? true : undefined}>
                {cut && ' '}
                {short}
              </span>
              {state && (
                <span aria-hidden="true">
                  {' '}
                  <StateTag state={state} />
                </span>
              )}
              {tags && <span> {tags}</span>}
            </span>
            {rest && (
              <span className={styles.rest} aria-hidden="true">
                {' '}
                {rest}
              </span>
            )}
            {brand && <span className={styles.under}> {brand}</span>}
            {per && <span className={quiet ? styles.spoken : styles.under}> {per}</span>}
            {(quantity || kcal) && (
              <span className={styles.amount}>
                {quantity && <span> {quantity}</span>}
                {kcal && <span className={styles.kcal}> {kcal}</span>}
              </span>
            )}
            {foot && <span className={styles.foot}> {foot}</span>}
          </span>
        </button>
        {(onAdd || menu) && (
          <span className={cx(styles.trailing, !!menu && styles.both)}>
            {menu && <IconButton label={`Plus : ${name}`} icon="more" onPress={openMenu} />}
            {onAdd && <IconButton label={`Ajouter ${name}`} icon="plus" tone="fill" onPress={onAdd} />}
          </span>
        )}
      </div>
      {children && <div className={styles.below}>{children}</div>}
    </li>
  );
}

/** Une action seule, son icône dans un rond : « Détailler avec Claude », « Produits en ligne ». */
export function ActionList({ label, icon, detail, onPress }: { label: string; icon: IconName; detail?: ReactNode; onPress: () => void }) {
  return (
    <List>
      <Row title={label} icon={icon} detail={detail} onPress={onPress} />
    </List>
  );
}
