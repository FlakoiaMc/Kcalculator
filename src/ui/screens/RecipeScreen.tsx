import { useEffect, useState } from 'react';
import { fmtKcal } from '../../core/format.ts';
import { PORTIONS } from '../../core/measure.ts';
import type { Db } from '../../db/db.ts';
import { foodById } from '../../db/foods.ts';
import { deleteRecipe, recipeView, setRecipe, type RecipeLine } from '../../db/recipes.ts';
import styles from '../entry/Entry.module.css';
import { Drawings } from '../entry/Photo.tsx';
import { sumText } from '../home/amounts.ts';
import { ActionRow, List, NumberField, Screen, Section, StepperField } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import { back, goTab, openSheet } from '../nav.ts';
import { PortionValues } from '../recipe/PortionValues.tsx';
import { useEmptyRecipe } from '../recipe/recipe.ts';
import { RecipeName } from '../recipe/RecipeName.tsx';
import { RecipeRow } from '../recipe/RecipeRow.tsx';

/** La recette et la fiche de chaque ligne, lues ensemble : l'éditeur s'ouvre avec toutes ses mesures. */
async function readRecipe(db: Db, recipeId: number) {
  const view = await recipeView(db, recipeId);
  if (!view) return null;
  const cards = await Promise.all(view.lines.map(({ food_id }) => (food_id === null ? null : foodById(db, food_id))));
  return { ...view, cards };
}

/** Une recette, écrite pour tout le plat (R1). `lineId` : la ligne à ouvrir en arrivant. */
export function RecipeScreen({ recipeId, lineId }: { recipeId: number; lineId?: number }) {
  const view = useLive((db) => readRecipe(db, recipeId), [recipeId]);
  const [open, setOpen] = useState(lineId);
  // L'aliment changé, la feuille d'ajout revient sur cet écran, déjà là, avec la ligne à rouvrir.
  const [asked, setAsked] = useState(lineId);
  if (asked !== lineId) {
    setAsked(lineId);
    setOpen(lineId);
  }
  useEmptyRecipe(recipeId, view ? view.lines.length === 0 : undefined);
  useEffect(() => {
    if (view === null) goTab('home');
  }, [view]);

  if (!view) return <Screen title="Recette">{null}</Screen>;
  const { recipe, lines, cards, total, portion } = view;

  const changeFood = (line: RecipeLine) => {
    setOpen(line.id); // `lineId` peut déjà être celle-ci : revenir avec la même valeur n'ouvrirait rien
    openSheet({ name: 'add', recipeId, replaceLineId: line.id });
  };
  const remove = () =>
    openSheet({
      name: 'confirm',
      title: `Supprimer la recette « ${recipe.name} » ?`,
      text: 'Les repas déjà notés ne changent pas.',
      action: 'Supprimer',
      run: () => {
        back(); // d'abord : la recette ne se vide pas sous les yeux
        void write((db) => deleteRecipe(db, recipeId));
      },
    });

  return (
    <Screen
      title="Recette"
      heading={
        <div className={styles.top}>
          <Drawings lines={lines} />
          <div className={styles.title}>
            <RecipeName recipe={recipe} />
          </div>
        </div>
      }
    >
      {lines.length > 0 && (
        <Section title="Pour 1 portion">
          <PortionValues portion={portion} lines={lines.length} />
        </Section>
      )}
      <Section
        title="Pour tout le plat"
        aside={lines.length > 0 && sumText(fmtKcal, total.kcal, total.kcal_unknown, lines.length)}
      >
        <div className={styles.foods}>
          <List>
            {lines.map((line, i) => (
              <RecipeRow
                key={line.id}
                line={line}
                card={cards[i]!}
                open={open === line.id}
                onToggle={() => setOpen(open === line.id ? undefined : line.id)}
                onChangeFood={() => changeFood(line)}
              />
            ))}
            <ActionRow label="Ajouter un aliment" icon="plus" onPress={() => openSheet({ name: 'add', recipeId })} />
          </List>
        </div>
      </Section>
      <List>
        <StepperField
          label="Portions"
          value={recipe.yield_portions}
          {...PORTIONS}
          onChange={(yield_portions) => write((db) => setRecipe(db, recipeId, { yield_portions }))}
        />
        <NumberField
          label="Poids cuit"
          unit="g"
          integer
          optional
          min={1}
          max={50000}
          value={recipe.cooked_weight}
          onChange={(cooked_weight) => write((db) => setRecipe(db, recipeId, { cooked_weight }))}
        />
      </List>
      <List>
        <ActionRow label="Supprimer la recette" icon="trash" onPress={remove} />
      </List>
    </Screen>
  );
}
