import { useEffect, useRef, useState } from 'react';
import type { Category } from '../../core/dish.ts';
import { fmt, plural } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import type { Section } from '../../core/types.ts';
import { recipeView } from '../../db/recipes.ts';
import { addDishAndReturn } from '../add/add.ts';
import styles from '../dish/Dish.module.css';
import { Ingredients } from '../dish/Ingredients.tsx';
import { addAndGoHome, dayFrom, editDish, leftAfter, ownId, starDish } from '../dish/log.ts';
import { AT, labelsText, leftText, shownOf, siteOf, type Shown } from '../dish/shown.ts';
import { DishStage, DishThumb } from '../dish/Stage.tsx';
import { PageSteps, Steps, useTranslation } from '../dish/Steps.tsx';
import { sumText } from '../home/amounts.ts';
import {
  ActionRow, Button, cx, EmptyState, Fiche, Icon, IconButton, List, MACROS, Screen, Segments, Switch, Tag, toneClass,
} from '../kit/index.ts';
import { useLayer } from '../layer.ts';
import { loadLibrary, mealNow, useDish, useLibrary, type ShelfDish } from '../library.ts';
import { useLive } from '../live.ts';
import { back, openSheet, sectionNow, useNav } from '../nav.ts';
import { pastelOf } from '../picture/MealPicture.tsx';
import { CATEGORY_TONES, categoryName } from '../recipes/CategoryTags.tsx';

interface DishScreenProps {
  dish: string;
  section?: Section;
  adapted?: boolean;
}

/** La fiche d'une recette (R11, R14, R17). */
export function DishScreen({ dish: ref, section, adapted }: DishScreenProps) {
  const { dishes } = useLibrary(true); // après un import, la bibliothèque n'est pas encore là : cette fiche l'attend
  const opened = useDish(ref);
  // Modifiée, la mienne remplace l'originale (R12) : au retour de l'écran où elle se modifie, la fiche est la sienne.
  const dish = dishes.find((one) => one.ref.startsWith('recipe:') && ref === `mealdb:${one.mealId}`) ?? opened;
  useGoneWith(dish);
  return dish ? <Dish dish={dish} asked={adapted} {...(section && { section })} /> : <Absent recipeId={ownId({ ref })} />;
}

/** Pas encore lue, pas encore téléchargée (R8), ou effacée. */
function Absent({ recipeId }: { recipeId: number | null }) {
  const { state, letters, tables } = useLibrary();
  const own = recipeId !== null;
  // Tout juste rangée, une des miennes est dans la base avant d'être ici : elle ne se dit effacée qu'une fois la base relue.
  const deleted = useLive(async (db) => own && !(await recipeView(db, recipeId)), [recipeId]);
  const waiting = state === 'waiting' && !own;
  return (
    <Screen title="Recette">
      {waiting && (
        <EmptyState text="Les recettes se chargent une fois, avec du réseau.">
          <Button onPress={() => void loadLibrary()}>Réessayer</Button>
        </EmptyState>
      )}
      {state === 'loading' && tables && !own && <EmptyState text={`Les recettes arrivent : ${letters} ${plural(letters, 'lettre')} sur 26.`} />}
      {(own ? deleted : state === 'ready') && <EmptyState text="Cette recette n'est plus là." />}
    </Screen>
  );
}

/** Ouverte depuis la feuille d'ajout, elle verse ses aliments dans l'entrée en cours, et la feuille revient. undefined : ouverte d'ailleurs. */
function useAddSheet() {
  const { id } = useLayer();
  // Lu une fois : pendant qu'elle s'en va, son bouton ne change pas de mots.
  const [sheet] = useState(() => {
    const { layers } = useNav.getState();
    const under = layers[layers.findIndex((layer) => layer.id === id) - 1];
    return under?.kind === 'sheet' && under.sheet.name === 'add' ? under.sheet : undefined;
  });
  return sheet;
}

/** Supprimée depuis l'écran où elle se modifie, sa fiche s'en va avec elle. */
function useGoneWith(dish: ShelfDish | null | undefined): void {
  const { top, leaving } = useLayer();
  const seen = useRef(false);
  useEffect(() => {
    if (dish) seen.current = true;
    else if (seen.current && top && !leaving) back();
  }, [dish, top, leaving]);
}

function Dish({ dish, section = sectionNow(), asked }: { dish: ShelfDish; section?: Section; asked: boolean | undefined }) {
  const { stars, strict } = useLibrary();
  // Ouverte sur sa version low FODMAP si on l'a demandée ainsi, ou si je n'en veux pas d'autre (R17).
  const [chosen, choose] = useState<boolean | undefined>(asked || undefined);
  const shown = shownOf(dish, chosen ?? strict);
  const { totals, lines } = shown;
  const [tab, setTab] = useState<'ingredients' | 'steps'>('ingredients');
  const [cooked, cook] = useState<number>(); // tant qu'on n'y touche pas : autant que la recette
  const meal = dish.mealId ? mealNow(dish.mealId) : undefined;
  const page = dish.mealId ? null : dish.source;
  const translation = useTranslation(meal, tab === 'steps');
  const starred = stars.has(dish.ref);
  const [busy, setBusy] = useState(false);
  const sheet = useAddSheet();
  const add = async () => {
    setBusy(true);
    try {
      await (sheet ? addDishAndReturn(dish, shown.adapted) : addAndGoHome(dish, { adapted: shown.adapted, section }));
    } catch {
      setBusy(false); // write() a déjà montré l'erreur
    }
  };
  const roomy = !dish.adapted; // l'interrupteur prend la place d'un bout d'assiette, comme sur la maquette

  return (
    <Fiche
      title={dish.title}
      pastel={pastelOf(Number(dish.ref.split(':')[1]))}
      stage={roomy ? 252 : 190}
      picture={<DishStage dish={dish} size={roomy ? 296 : 240} />}
      action={
        <IconButton
          label={starred ? 'Retirer des favoris' : 'Mettre en favori'}
          icon={starred ? 'starred' : 'star'}
          tone="top"
          onPress={() => void starDish(dish, !starred).catch(() => {})}
        />
      }
      compact={
        <>
          <DishThumb dish={dish} />
          <span className={styles.compact} aria-hidden="true">
            <b>{dish.title}</b>
            <small>{sumText((x) => `${x === null ? '?' : fmt(x)}\u00a0kcal`, totals.kcal, totals.kcal_unknown, lines.length)}</small>
          </span>
        </>
      }
      footer={
        <>
          <Button tone="primary" wide disabled={busy} onPress={() => void add()}>
            {sheet?.entryId ? 'Ajouter à ce repas' : `Ajouter ${AT[section]}`}
          </Button>
          <Left shown={shown} />
        </>
      }
    >
      <div className={styles.head}>
        <h1 className={styles.name}>{dish.title}</h1>
        <Facts dish={dish} />
      </div>
      {dish.adapted && (
        <Swap changes={dish.adapted.version.changes.length} on={shown.adapted} onChange={choose} onCheck={() => openCheck(dish, shown)} />
      )}
      <Categories shown={shown} onCheck={() => openCheck(dish, shown)} />
      <Tiles shown={shown} />
      {(meal?.steps || page) && (
        <Segments
          label="Montrer"
          options={[{ value: 'ingredients', label: 'Ingrédients' }, { value: 'steps', label: 'Étapes' }]}
          value={tab}
          onChange={setTab}
        />
      )}
      {tab === 'ingredients' && <Ingredients dish={dish} shown={shown} portions={cooked ?? dish.portions} onPortions={cook} />}
      {tab === 'steps' && (meal ? <Steps meal={meal} translation={translation} changes={shown.changes} /> : page && <PageSteps page={page} changes={shown.changes} />)}
      <List>
        {shown.check && !shown.check.ok && !dish.adapted && (
          <ActionRow label="Contrôle low FODMAP" icon="search" detail={`${shown.check.admitted} sur ${shown.check.lines.length}`} onPress={() => openCheck(dish, shown)} />
        )}
        <ActionRow label="Modifier la recette" icon="edit" onPress={() => void editDish(dish).catch(() => {})} />
      </List>
    </Fiche>
  );
}

const openCheck = ({ ref }: ShelfDish, { adapted }: Shown) => openSheet({ name: 'fodmap', ref, ...(adapted && { adapted }) });

/** « 25 min », « 2 portions », « TheMealDB » : sa page là-bas, ou celle d'où elle vient. */
function Facts({ dish: { minutes, portions, mealId, source } }: { dish: ShelfDish }) {
  const page = mealId ? `https://www.themealdb.com/meal/${mealId}` : source;
  return (
    <p className={styles.facts}>
      <span>
        <Icon name="clock" size="1rem" />
        {minutes ?? '?'} min
      </span>
      <span>
        <Icon name="people" size="1rem" />
        {fmt(portions, 2)} {plural(portions, 'portion')}
      </span>
      {page && (
        <a href={page} target="_blank" rel="noopener">
          <Icon name="link" size="1rem" />
          {mealId ? 'TheMealDB' : siteOf(page)}
        </a>
      )}
    </p>
  );
}

/** « Version low FODMAP, 3 changements » : l'interrupteur, et le contrôle derrière son nom, comme sur la maquette. */
function Swap({ changes, on, onChange, onCheck }: { changes: number; on: boolean; onChange: (on: boolean) => void; onCheck: () => void }) {
  const count = `${changes} ${plural(changes, 'changement')}`;
  return (
    <div className={styles.swap}>
      <button type="button" className={styles.swapText} aria-label={`Version low FODMAP, ${count} : voir le contrôle`} onClick={onCheck}>
        Version low FODMAP
        <small>{count}</small>
      </button>
      <Switch label={`Version low FODMAP, ${count}`} checked={on} onChange={onChange} inset />
    </div>
  );
}

/** Low FODMAP d'abord : elle seule se touche, et montre son contrôle (R16). Adaptée, elle le dit (R17). */
function Categories({ shown: { categories, adapted, check }, onCheck }: { shown: Shown; onCheck: () => void }) {
  const low: Category | 'adapted' | null = adapted ? 'adapted' : categories.includes('low_fodmap') ? 'low_fodmap' : null;
  const others = categories.filter((category) => category !== 'low_fodmap');
  if (!low && !others.length) return null;
  return (
    <>
      <div className={styles.tags}>
        {low && (
          <button type="button" className={styles.check} onClick={onCheck}>
            <Tag tone={CATEGORY_TONES[low]}>
              {categoryName(low)}
              <Icon name="next" size="0.9em" />
            </Tag>
          </button>
        )}
        {others.map((category) => (
          <Tag key={category} tone={CATEGORY_TONES[category]}>
            {categoryName(category)}
          </Tag>
        ))}
      </div>
      {low && check && check.labels.length > 0 && <p className={styles.note}>{labelsText(check.labels)}</p>}
    </>
  );
}

/** Calories et macros d'une part (J19) : inconnues, « ? » ; incomplètes, « au moins ». */
function Tiles({ shown: { totals, lines } }: { shown: Shown }) {
  const tile = (key: 'kcal' | 'protein' | 'carbs' | 'fat', label: string, unit: string, tone: string | undefined) => {
    const unknown = totals[`${key}_unknown`];
    const nothing = unknown > 0 && (unknown === lines.length || round(totals[key]) === 0); // « au moins 0 » ne dirait rien
    return (
      <div key={key} className={cx(styles.tile, tone)}>
        {unknown > 0 && !nothing && <small>au moins</small>}
        <b>
          {nothing ? '?' : fmt(totals[key])}
          {unit}
        </b>
        <small>{label}</small>
      </div>
    );
  };
  return (
    <div className={styles.tiles} role="group" aria-label="Pour une part">
      {tile('kcal', 'kcal', '', styles.plain)}
      {MACROS.map(({ key, label }) => tile(key, label, '\u00a0g', toneClass(key)))}
    </div>
  );
}

/** « Il te restera 297 kcal », ou « 120 de trop » ; rien sans cible, ni si les calories de la recette sont inconnues. */
function Left({ shown: { totals, lines } }: { shown: Shown }) {
  const day = useNav(dayFrom);
  const known = totals.kcal_unknown < lines.length;
  const left = useLive((db) => (known ? leftAfter(db, day, totals) : Promise.resolve(null)), [day, known, totals.kcal, totals.kcal_unknown]);
  if (!left) return null;
  const [lead, amount] = leftText(left);
  return (
    <p className={styles.left}>
      {lead}
      <b>{amount}</b>
    </p>
  );
}
