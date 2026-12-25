import { useState } from 'react';
import type { Category } from '../../core/dish.ts';
import { fmtKcal } from '../../core/format.ts';
import { activeFilters, blocking, NO_FILTERS, withoutFilter, type Filters } from '../../core/recipeSearch.ts';
import { Button, Segments, Sheet, Switch } from '../kit/index.ts';
import { ignoreDoubleTap } from '../kit/press.ts';
import { categoryName, CATEGORY_TONES } from '../recipes/CategoryTags.tsx';
import { screenUnder, seeResults, setFilters } from '../recipes/choice.ts';
import styles from '../recipes/results/Filters.module.css';
import { Strict } from '../recipes/results/Strict.tsx';
import { Toggle } from '../recipes/results/Toggle.tsx';
import { useFound } from '../recipes/results/useFound.ts';
import { chipText, FEASIBLE, FITS, recipesText, withoutText } from '../recipes/results/words.ts';

/** Dans l'ordre de la maquette. « De saison » et « Low FODMAP strict » ont leur interrupteur ; 15 min, son segment. */
const OFFERED: readonly Category[] = ['protein', 'mediterranean', 'light', 'vegetarian', 'fish', 'fiber'];
const ELSEWHERE: readonly Category[] = ['low_fodmap', 'in_season'];
/** 0 : peu importe. */
const TIMES = [15, 25, 40, 0].map((value) => ({ value, label: value ? `${value} min` : 'Peu importe' }));

/** Les filtres des recettes (R20) : chacun vaut dès qu'on le touche, et le bouton dit ce qu'il laisse. */
export function FiltersSheet() {
  const [under] = useState(screenUnder);
  const { filters, context, hits, cards } = useFound(under);
  // Une envie ou un moment, venus d'ailleurs, restent là tant que la feuille est ouverte : enlevés, ils peuvent revenir.
  const [came] = useState(filters);
  const extras = came.categories.filter((category) => !OFFERED.includes(category) && !ELSEWHERE.includes(category));
  const remaining = context?.remaining ?? null;
  const emptyFridge = context?.stock.fridge.size === 0;
  const block = context && cards?.length === 0 ? blocking(hits, filters, context) : null;

  const has = (category: Category) => filters.categories.includes(category);
  const change = (some: Partial<Filters>) => setFilters({ ...filters, ...some });
  const toggle = (category: Category) =>
    change({ categories: has(category) ? filters.categories.filter((one) => one !== category) : [...filters.categories, category] });

  return (
    <Sheet
      title="Filtres"
      full
      header={
        <div className={styles.head}>
          <h2>Filtres</h2>
          <button type="button" disabled={!activeFilters(filters).length} onClick={() => setFilters(NO_FILTERS)}>
            Tout effacer
          </button>
        </div>
      }
      footer={
        <div className={styles.footer} role="status">
          {block && (
            <Button
              tone="card"
              wide
              onPress={() => {
                ignoreDoubleTap(); // il s'en va, et « Voir » vient sous le doigt
                setFilters(withoutFilter(filters, block.filter));
              }}
            >
              {withoutText(block, filters, remaining)}
            </Button>
          )}
          <Button tone="primary" wide disabled={cards?.length === 0} onPress={seeResults}>
            {cards ? `Voir ${recipesText(cards.length)}` : 'Voir les recettes'}
          </Button>
        </div>
      }
    >
      <Strict on={has('low_fodmap')} onChange={() => toggle('low_fodmap')} />
      <section>
        <h3 className={styles.title}>Catégories</h3>
        <div className={styles.choices}>
          {[...OFFERED, ...extras].map((category) => (
            <Toggle key={category} tone={CATEGORY_TONES[category]} on={has(category)} onPress={() => toggle(category)}>
              {categoryName(category)}
            </Toggle>
          ))}
          {came.kinds.length > 0 && (
            <Toggle tone="hazelnut" on={filters.kinds.length > 0} onPress={() => change({ kinds: filters.kinds.length ? [] : came.kinds })}>
              {chipText('kinds', came, remaining)}
            </Toggle>
          )}
        </div>
      </section>
      <section>
        <h3 className={styles.title}>Temps</h3>
        <Segments label="Temps" options={TIMES} value={filters.minutes ?? 0} onChange={(minutes) => change({ minutes: minutes || null })} />
      </section>
      <div className={styles.switches}>
        <div>
          <Switch
            label={FITS}
            inset
            checked={filters.fits}
            disabled={!!context && remaining === null && !filters.fits}
            onChange={(fits) => change({ fits })}
          />
          {context && <p className={styles.detail}>{leftText(remaining)}</p>}
        </div>
        <Switch label="De saison" inset checked={has('in_season')} onChange={() => toggle('in_season')} />
        {under !== 'feasible' && (
          <div>
            <Switch
              label={FEASIBLE}
              inset
              checked={filters.feasible}
              disabled={emptyFridge && !filters.feasible}
              onChange={(feasible) => change({ feasible })}
            />
            {emptyFridge && <p className={styles.detail}>Scanne d'abord ton frigo</p>}
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** Ce qu'il reste aujourd'hui, tel que l'accueil le dit. */
function leftText(remaining: number | null): string {
  if (remaining === null) return "Choisis d'abord tes cibles";
  return remaining < 0 ? `${fmtKcal(-remaining)} de trop aujourd'hui` : `${fmtKcal(remaining)} au plus par portion`;
}
