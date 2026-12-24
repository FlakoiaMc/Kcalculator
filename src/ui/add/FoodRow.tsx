import type { ReactNode } from 'react';
import { emojiOf } from '../../core/emoji.ts';
import { Icon, IconButton, List, Row, type IconName } from '../kit/index.ts';
import { openSheet, type MenuAction } from '../nav.ts';
import { useLongPress } from '../kit/useLongPress.ts';
import styles from './FoodRow.module.css';
import { shortName } from './results.ts';

interface FoodRowProps {
  /** En entier : l'écran le coupe à la première virgule, VoiceOver le dit d'un trait. */
  name: string;
  /** Sans dessin reconnu ; sinon, une assiette. */
  icon?: IconName;
  state?: 'cru' | 'cuit' | null;
  /** « valeurs douteuses ». */
  tags?: ReactNode;
  brand?: string | null;
  /** Ce que vaut la fiche : « 155 kcal pour 100 g ». */
  per?: string;
  /** Le + ajoute justement 100 g : une seule fois à l'écran suffit. */
  same?: boolean;
  /** Ce qu'ajoute le + : « 1 bol · 180 g », et ses calories. */
  quantity?: ReactNode;
  kcal?: string | false;
  onPress: () => void;
  /** Le + ; absent quand on change l'aliment d'une ligne. */
  onAdd?: false | (() => void);
  menu?: readonly MenuAction[];
  children?: ReactNode;
}

/** Un résultat : son dessin, son nom court, ce qu'ajoute son + (A11). Dans une List. */
export function FoodRow(props: FoodRowProps) {
  const { name, icon, state, tags, brand, per, same, quantity, kcal, onPress, onAdd, menu, children } = props;
  const [short, rest] = shortName(name);
  const drawing = emojiOf(name);
  const openMenu = () => openSheet({ name: 'menu', title: name, actions: menu! });
  const longPress = useLongPress(menu && openMenu);
  return (
    <li className={styles.row}>
      <div className={styles.line}>
        <button type="button" className={styles.main} onClick={onPress} {...longPress}>
          <span className={styles.tile} aria-hidden="true" data-decor data-emoji={drawing ?? (icon ? '' : '🍽️')}>
            {!drawing && icon && <Icon name={icon} size={24} />}
          </span>
          <span className={styles.body}>
            <span className={styles.head}>
              {/* Coupé pour l'œil seulement : VoiceOver lit le nom d'un trait. */}
              {rest && <span className={styles.spoken}>{name}</span>}
              <span className={styles.name} aria-hidden={rest ? true : undefined}>
                {rest && ' '}
                {short}
              </span>
              {/* « Riz blanc, cru » : l'étiquette le montre déjà. */}
              {rest && !(state && /^(crue?|cuite?)s?$/.test(rest)) && (
                <span className={styles.rest} aria-hidden="true">
                  {' '}
                  {rest}
                </span>
              )}
              {state && (
                <span className={styles.state} aria-hidden="true">
                  {' '}
                  {state}
                </span>
              )}
              {tags && <span className={styles.tags}> {tags}</span>}
            </span>
            {brand && <span className={styles.rest}> {brand}</span>}
            {per && <span className={same ? styles.spoken : styles.per}> {per}</span>}
            {(quantity || kcal) && (
              <span className={styles.amount}>
                {quantity && <span> {quantity}</span>}
                {kcal && <span className={styles.kcal}> {kcal}</span>}
              </span>
            )}
          </span>
        </button>
        {(onAdd || menu) && (
          <span className={styles.trailing}>
            {onAdd && <IconButton label={`Ajouter ${name}`} icon="plus" tone="fill" onPress={onAdd} />}
            {menu && <IconButton label={`Plus : ${name}`} icon="more" onPress={openMenu} />}
          </span>
        )}
      </div>
      {children && <div className={styles.below}>{children}</div>}
    </li>
  );
}

/** Une action seule, son icône dans un rond : « Copier d'hier », « Détailler avec l'IA ». */
export function ActionList({ label, icon, detail, onPress }: { label: string; icon: IconName; detail?: ReactNode; onPress: () => void }) {
  return (
    <List>
      <Row title={label} icon={icon} detail={detail} onPress={onPress} />
    </List>
  );
}
