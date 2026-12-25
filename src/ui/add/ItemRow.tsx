import { PER } from '../../core/foodForm.ts';
import { fmtKcal } from '../../core/format.ts';
import { fmtQuantity, quantityToAdd } from '../../core/measure.ts';
import { factor } from '../../core/nutrition.ts';
import { stateOf } from '../../core/search.ts';
import type { Quantity } from '../../core/types.ts';
import type { FoodCard } from '../../db/foods.ts';
import { partQuantity } from '../../db/parts.ts';
import { Badge } from '../kit/index.ts';
import { addAndStay, pick } from './add.ts';
import styles from './Add.module.css';
import { foodMenu } from './foodMenu.ts';
import { FoodRow } from './FoodRow.tsx';
import type { PackAnswer } from './products.ts';
import { FoodThumb } from './Thumb.tsx';

interface ItemRowProps {
  item: FoodCard | PackAnswer;
  /** Ce qu'ajoute le + d'une fiche ; undefined : pas encore lu. Un produit du pack, lui, le dit tout seul. */
  quantity?: Quantity | undefined;
  /** On choisit l'aliment d'une ligne, qui garde son poids : ni +, ni quantité. */
  replacing: boolean;
  big?: boolean;
}

/** Un aliment ou un produit de la feuille d'ajout (A11). */
export function ItemRow({ item, replacing, big, ...given }: ItemRowProps) {
  const packed = 'code' in item;
  const { name, brand, basis, kcal } = item;
  const food = packed ? { code: item.code } : item.id;
  const quantity = replacing ? undefined : packed ? usual(item) : given.quantity;
  const same = !!quantity && factor({ ...quantity, basis }) === 1;
  const doubt = !packed && item.quality_note && (
    <span className={styles.doubt}>
      <Badge icon="warning">valeurs douteuses</Badge>
    </span>
  );
  return (
    <FoodRow
      name={name}
      state={stateOf(item.label)}
      tags={doubt}
      brand={brand ?? (same && !packed && item.source === 'ciqual' ? 'Table Ciqual' : null)}
      per={`${fmtKcal(kcal)} pour ${PER[basis]}`}
      same={same}
      {...(quantity && { quantity: fmtQuantity(quantity, basis), kcal: fmtKcal(kcal === null ? null : kcal * factor({ ...quantity, basis })) })}
      picture={<FoodThumb name={name} food={packed ? { source: 'off', source_code: item.code, image_url: item.image_url } : item} big={big} />}
      {...(big && { big })}
      onPress={() => void pick(food)}
      onAdd={!replacing && (() => void addAndStay(food))}
      {...(!packed && { menu: foodMenu(item) })}
    />
  );
}

/** Comme une fois le produit recopié : ses mesures dans l'ordre de l'emballage, sa part si c'est un plat préparé (P14). */
function usual({ basis, is_dish, units }: PackAnswer): Quantity {
  const own = units.map((unit, position) => ({ ...unit, position }));
  return is_dish ? partQuantity(own, basis) : quantityToAdd(basis, own);
}
