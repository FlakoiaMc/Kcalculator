import { memo } from 'react';
import { PER } from '../../core/foodForm.ts';
import { fmtKcal } from '../../core/format.ts';
import { fmtQuantity } from '../../core/measure.ts';
import { stateOf } from '../../core/search.ts';
import type { FoodItem } from '../../core/types.ts';
import { quantitiesToAdd, recentFoodIds } from '../../db/foods.ts';
import { useFoods, useFoodsNote } from '../foods.ts';
import { ActionRow, Badge, EmptyState, IconButton, List, Row, Section, StateTag } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { push } from '../nav.ts';
import { addAndStay, pick } from './add.ts';
import styles from './Add.module.css';
import { Detail } from './Detail.tsx';
import { foodMenu } from './foodMenu.ts';
import { Online } from './Online.tsx';
import { searchable, sortFoods } from './results.ts';

/** « Déjà utilisés », les réponses, « Détailler avec l'IA », « Produits en ligne », puis « Créer », toujours dernier (A12). `replacing` : on choisit l'aliment d'une ligne, qui garde son poids. */
export const Results = memo(function Results({ query, replacing }: { query: string; replacing: boolean }) {
  const foods = useFoods();
  const note = useFoodsNote();
  const recent = useLive((db) => recentFoodIds(db, -1), []);
  const { used, others } = foods && recent ? sortFoods(query, foods, recent) : { used: [], others: [] };
  const ids = [...used, ...others].map(({ id }) => id);
  const quantities = useLive((db) => quantitiesToAdd(db, ids), [ids.join()]);

  const row = (item: FoodItem) => {
    const quantity = quantities?.get(item.id);
    return (
      <Row
        key={item.id}
        title={item.name}
        tags={
          <>
            <StateTag state={stateOf(item.label)} />
            {item.quality_note && (
              <span className={styles.doubt}>
                <Badge icon="warning">valeurs douteuses</Badge>
              </span>
            )}
          </>
        }
        detail={
          <>
            {item.brand && <span>{item.brand} </span>}
            <span>
              {fmtKcal(item.kcal)} pour {PER[item.basis]}
            </span>
          </>
        }
        note={!replacing && quantity && fmtQuantity(quantity, item.basis)}
        onPress={() => void pick(item.id)}
        trailing={
          !replacing && (
            <IconButton label={`Ajouter ${item.name}`} icon="plus" tone="fill" onPress={() => void addAndStay(item.id)} />
          )
        }
        menu={foodMenu(item)}
      />
    );
  };

  const asked = query.trim();
  const empty = searchable(query) ? `Rien pour “${asked}”.` : "Tape le nom d'un aliment.";
  const text = note || (recent && !ids.length ? empty : '');
  return (
    <>
      {text && <EmptyState text={text} />}
      {used.length > 0 && (
        <Section title="Déjà utilisés">
          <List>{used.map(row)}</List>
        </Section>
      )}
      {others.length > 0 && (
        <Section title="Résultats">
          <List>{others.map(row)}</List>
        </Section>
      )}
      {searchable(query) && (
        <>
          {!replacing && <Detail query={asked} />}
          <Online key={asked} query={asked} replacing={replacing} />
          <List>
            <ActionRow label={`Créer “${asked}”`} icon="plus" onPress={() => push({ name: 'food', seedName: asked })} />
          </List>
        </>
      )}
    </>
  );
});
