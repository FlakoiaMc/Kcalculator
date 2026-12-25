import { useDeferredValue, useMemo } from 'react';
import type { FodmapRule, Ingredient } from '../../core/dish.ts';
import { admits, choose, type FodmapCheck, type FodmapChoices } from '../../core/fodmap.ts';
import { fmt } from '../../core/format.ts';
import { prepare, search } from '../../core/search.ts';
import { readState, writeState } from '../../db/state.ts';
import type { RecipeTables } from '../../recipes/tables.ts';
import { cx, EmptyState, Icon, List, Switch } from '../kit/index.ts';
import { FODMAP_CHOICES } from '../library.ts';
import { write } from '../live.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { toast } from '../toast.ts';
import styles from './Fodmap.module.css';
import { labelsText, reasonText } from './shown.ts';

/** « 7 sur 7 », puis chaque ingrédient, ceux qui sont refusés d'abord, avec la raison (R16). */
export function Control({ check: { admitted, lines, labels } }: { check: FodmapCheck }) {
  const one = lines.length === 1;
  return (
    <>
      <div className={styles.count}>
        <b>
          {admitted} sur {lines.length}
        </b>
        <span className={styles.bar} aria-hidden="true">
          {lines.map((_, i) => (
            <span key={i} data-on={i < admitted || undefined} />
          ))}
        </span>
        <p>{one ? 'ingrédient connu comme pauvre' : 'ingrédients connus comme pauvres'} en FODMAP</p>
      </div>
      <ul className={styles.chips} aria-label="Ingrédients">
        {lines
          .toSorted((a, b) => Number(a.ok) - Number(b.ok))
          .map((line, i) => {
            const { ok, line: { name, ingredient } } = line;
            const reason = reasonText(line);
            return (
              <li key={i} className={cx(!ok && styles.refused)}>
                <FoodPicture food={{ name, key: ingredient?.key ?? null }} size={30} />
                <span className={styles.words}>
                  {name}
                  {reason && <small> {reason}</small>}
                </span>
                {ok && (
                  <>
                    <span className={styles.hidden}>admis</span>
                    <span className={styles.ok}>
                      <Icon name="check" size={16} />
                    </span>
                  </>
                )}
              </li>
            );
          })}
      </ul>
      {labels.length > 0 && <p className={styles.note}>{labelsText(labels)}</p>}
    </>
  );
}

/** Ceux que tout le monde connaît, comme sur la maquette, et leur image ; la liste entière est derrière « Modifier ». */
const KNOWN: Readonly<Record<string, string>> = {
  ...{ oignon: 'onion', ail: 'garlic', échalote: 'shallots', poireau: 'leek' },
  ...{ 'farine de blé': 'flour', lait: 'milk', pomme: 'apples', champignon: 'mushrooms' },
};

const capital = (name: string) => name[0]!.toUpperCase() + name.slice(1);

/** L'image de l'ingrédient qui porte le mieux ce nom. */
const pictureOf = (name: string, ingredients: readonly Ingredient[]): string | null =>
  KNOWN[name] ?? (ingredients.find(({ fodmap, base }) => fodmap === name && base === name) ?? ingredients.find(({ fodmap }) => fodmap === name))?.key ?? null;

/** « Toujours écartés » : ce que j'écarte moi-même, puis les plus connus de la liste (R16). */
export function Excluded({ tables: { fodmap, ingredients }, choices }: { tables: RecipeTables; choices: FodmapChoices }) {
  const mine = fodmap.filter(({ name }) => choices[name] === false);
  const known = Object.keys(KNOWN).flatMap((name) => fodmap.filter((rule) => rule.name === name && !admits(rule, choices)));
  return (
    <ul className={styles.excluded} aria-label="Toujours écartés">
      {[...new Set([...mine, ...known])].map(({ name }) => (
        <li key={name}>
          <span className={styles.struck} aria-hidden="true">
            <FoodPicture food={{ name, key: pictureOf(name, ingredients) }} size={34} />
            <svg viewBox="0 0 50 50" data-decor>
              <path d="M9 41 41 9" />
            </svg>
          </span>
          {capital(name)}
        </li>
      ))}
    </ul>
  );
}

/** Ce que la liste dit d'un aliment, en trois mots ; et ce que j'y ai changé. */
function wordsOf({ name, status, cap }: FodmapRule, choices: FodmapChoices): string {
  const choice = choices[name];
  const changed = choice === undefined ? [] : [choice ? 'réadmis' : 'écarté'];
  const limits = choice === false ? [] : [cap !== null && `${fmt(cap)}\u00a0g au plus`, status === 'etiquette' && "vérifie l'emballage"];
  return [capital(name), ...changed, ...limits].filter(Boolean).join(' · ');
}

/** Relue dans la même écriture : deux touchers rapides ne se perdent pas. */
const setRule = (rule: FodmapRule, on: boolean) =>
  write(async (tx) => writeState(tx, FODMAP_CHOICES, choose((await readState<FodmapChoices>(tx, FODMAP_CHOICES)) ?? {}, rule, on)));

export async function resetRules(choices: FodmapChoices): Promise<void> {
  await write((tx) => writeState(tx, FODMAP_CHOICES, {}));
  toast("Liste d'origine", () => write((tx) => writeState(tx, FODMAP_CHOICES, choices)));
}

/** Tous les aliments de fodmap.csv, à écarter ou à réadmettre. Allumé : il passe. */
export function Rules({ rules, choices, query }: { rules: readonly FodmapRule[]; choices: FodmapChoices; query: string }) {
  const index = useMemo(() => rules.map((rule) => prepare({ rule, label: rule.name, group: null, subgroup: null })), [rules]);
  const asked = useDeferredValue(query.trim());
  const found = useMemo(() => (asked.length < 2 ? rules : search(asked, index, Infinity).map(({ item }) => item.rule)), [asked, rules, index]);
  if (!found.length) return <EmptyState text={`Rien pour “${asked}”. Un aliment absent de la liste est écarté.`} />;
  return (
    <List label="Aliments de la liste">
      {found.map((rule) => (
        <li key={rule.name} className={styles.rule}>
          <Switch label={wordsOf(rule, choices)} checked={admits(rule, choices)} onChange={(on) => setRule(rule, on)} />
        </li>
      ))}
    </List>
  );
}
