import type { Packaging } from '../../db/parts.ts';
import { splitPackage } from '../journal.ts';
import { ActionRow, List } from '../kit/index.ts';
import type { MenuAction } from '../nav.ts';
import { toast } from '../toast.ts';
import { detailWithClaude } from './detail.ts';
import meal from './Meal.module.css';
import { useOnline } from './online.ts';
import { isDish, type MealView } from './read.ts';

const SHORT = "Sa liste d'ingrédients ne suffit pas.";
const NOT_YET = "Tel quel pour l'instant.";

/** « Décomposer » (P14). Sa liste, pas encore lue, se lit d'abord ; ce qui l'empêche se dit. */
async function split({ lineIds, foodId }: Packaging): Promise<void> {
  const learned = await splitPackage(lineIds[0]!, foodId);
  if (learned === 'short') toast(SHORT);
  if (learned === 'offline') toast(NOT_YET);
}
const run = (pack: Packaging) => () => void split(pack).catch(() => {}); // write() a déjà montré l'erreur

/** Dans « ⋯ » : ce qu'un emballage dont la liste est connue permet (P14). */
export const splitAction = (pack: Packaging, label = 'Décomposer'): MenuAction => ({ label, icon: 'recipe', run: run(pack) });

/** Les plats du repas restés en une ligne : pourquoi, et de quoi les détailler (P14, A20). */
export function Undetailed({ view: { entry, lines, cards, packagings } }: { view: MealView }) {
  const online = useOnline();
  const several = lines.length > 1;
  return lines.map((line, i) => {
    const food = cards[i]?.food;
    if (!food || !isDish(food)) return null;
    const pack = packagings.find(({ split, lineIds }) => !split && lineIds[0] === line.id);
    const text = !pack || pack.canSplit ? '' : pack.canSplit === null ? NOT_YET : SHORT;
    const action =
      !pack || pack.canSplit === false ? (
        <ActionRow
          label="Détailler avec Claude"
          icon="spark"
          detail={several && !text && food.name}
          onPress={() => detailWithClaude(entry.id, several ? food.name : undefined)}
        />
      ) : (
        (pack.canSplit || online) && <ActionRow label="Décomposer" icon="recipe" detail={several && !text && food.name} onPress={run(pack)} />
      );
    return (
      <div key={line.id} className={meal.plain}>
        {text && <p>{several ? `${food.name} : ${text.slice(0, 1).toLowerCase()}${text.slice(1)}` : text}</p>}
        {action && <List>{action}</List>}
      </div>
    );
  });
}
