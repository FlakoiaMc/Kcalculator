import type { RecipeLine } from '../../db/recipes.ts';
import { foodMenu } from '../add/foodMenu.ts';
import styles from '../entry/Entry.module.css';
import { QuantityRow, type LineCard } from '../entry/QuantityRow.tsx';
import { Button } from '../kit/index.ts';
import { openSheet, push } from '../nav.ts';
import { deleteRecipeLine, setLine } from './recipe.ts';

interface RecipeRowProps {
  line: RecipeLine;
  card: LineCard;
  open: boolean;
  onToggle: () => void;
  onChangeFood: () => void;
}

/** La ligne d'une recette, pour tout le plat. */
export function RecipeRow({ line, card, open, onToggle, onChangeFood }: RecipeRowProps) {
  const { id, name, recipe_id } = line;
  return (
    <QuantityRow
      line={{ ...line, barcode: null, from_food_id: null }}
      card={card}
      open={open}
      find={
        <div className={styles.ways} role="group" aria-label={`Compléter ${name}`}>
          <Button icon="search" onPress={onChangeFood}>
            Chercher
          </Button>
          <Button
            icon="plus"
            onPress={() => {
              openSheet({ name: 'add', recipeId: recipe_id, replaceLineId: id }); // la fiche créée par-dessus remplace la ligne
              push({ name: 'food', seedName: name });
            }}
          >
            Créer
          </Button>
        </div>
      }
      // Sans `lineId` : la fiche chercherait cette ligne parmi celles des repas.
      menu={[{ label: "Changer l'aliment", icon: 'edit', run: onChangeFood }, ...(card ? foodMenu(card.food) : [])]}
      onToggle={onToggle}
      onQuantity={(next) => setLine(line, next)}
      onCorrect={() => card && push({ name: 'food', foodId: card.food.id })}
      onDelete={() => void deleteRecipeLine(line)}
    />
  );
}
