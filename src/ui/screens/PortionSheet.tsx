import { useState } from 'react';
import { fmtKcal } from '../../core/format.ts';
import { counterOf, PORTIONS, type Counter } from '../../core/measure.ts';
import { totals } from '../../core/nutrition.ts';
import { portionsFor } from '../../core/recipe.ts';
import { recipeView, type RecipeView } from '../../db/recipes.ts';
import { addPortions } from '../add/add.ts';
import styles from '../add/Add.module.css';
import { useDraft } from '../drafts.ts';
import { BigKcal, KcalCard, MacroCards } from '../entry/Amounts.tsx';
import entry from '../entry/Entry.module.css';
import { sumText } from '../home/amounts.ts';
import { Button, EmptyState, Segments, Sheet, Stepper } from '../kit/index.ts';
import { useLive } from '../live.ts';

type Way = 'portions' | 'grams';
const WAYS = [
  { value: 'portions', label: 'Portions' },
  { value: 'grams', label: 'Grammes servis' },
] as const;

/** Noter une recette, à la portion ou au poids servi (R2, R3). `entryId` : l'entrée en cours, si elle existe. */
export function PortionSheet({ recipeId, entryId }: { recipeId: number; entryId?: number }) {
  const view = useLive((db) => recipeView(db, recipeId), [recipeId]);
  return (
    <Sheet title={view?.recipe.name ?? 'Recette'}>
      {view && <Portion view={view} {...(entryId && { entryId })} />}
      {view === null && <EmptyState text="Cette recette n'existe plus." />}
    </Sheet>
  );
}

function Portion({ view: { recipe, lines }, entryId }: { view: RecipeView; entryId?: number }) {
  // Le poids se déduit des portions : passer de l'un à l'autre garde la même part.
  const [{ portions, way }, setDraft] = useDraft<{ portions: number; way: Way }>('draft.portion', { portions: 1, way: 'portions' });
  const setPortions = (portions: number) => setDraft({ portions, way });
  const { cooked_weight, yield_portions } = recipe;
  const weighed = cooked_weight === null ? undefined : { cooked_weight, yield_portions };
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      await addPortions(recipe.id, portions, entryId);
    } finally {
      setBusy(false);
    }
  };

  const served = totals(lines, portions / yield_portions);
  return (
    <div className={styles.portion}>
      {weighed && <Segments label="Compter en" options={WAYS} value={way} onChange={(way) => setDraft({ portions, way })} />}
      {weighed && way === 'grams' ? (
        <Stepper
          key="grams"
          label="Grammes servis"
          value={(portions / yield_portions) * weighed.cooked_weight}
          onChange={(grams) => setPortions(portionsFor(weighed, grams))}
          {...gramsOf(weighed.cooked_weight / yield_portions)}
        />
      ) : (
        <Stepper key="portions" label="Portions" value={portions} onChange={setPortions} {...PORTIONS} />
      )}
      <div className={entry.inSheet}>
        <KcalCard note={served.kcal_unknown > 0 && 'Il manque des valeurs.'}>
          <p role="status">
            <BigKcal text={sumText(fmtKcal, served.kcal, served.kcal_unknown, lines.length)} />
          </p>
        </KcalCard>
        <MacroCards total={served} lines={lines.length} />
      </div>
      <Button tone="primary" wide disabled={busy || !lines.length} onPress={() => void add()}>
        Ajouter
      </Button>
    </div>
  );
}

/** Le compteur des poids, dans les bornes des portions (J3). `one` : ce que pèse une portion. */
function gramsOf(one: number): Counter {
  const weight = counterOf({ label: 'g', amount: 1 });
  const [min, max] = [Math.max(weight.min, PORTIONS.min * one), Math.min(weight.max, PORTIONS.max * one)];
  return {
    min,
    max,
    step(x, direction) {
      const next = weight.step(x, direction);
      return next !== null && next >= min && next <= max ? next : null;
    },
  };
}
