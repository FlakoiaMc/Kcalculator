import { useDeferredValue, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { addDays } from '../../core/day.ts';
import { fmtKcal, plural } from '../../core/format.ts';
import { copyable, entryView } from '../../db/journal.ts';
import { recipeView } from '../../db/recipes.ts';
import { unlock, useField } from '../add/add.ts';
import styles from '../add/Add.module.css';
import { Alternatives } from '../add/Alternatives.tsx';
import { Describe, DescribeAction } from '../add/Describe.tsx';
import { ActionList } from '../add/FoodRow.tsx';
import { Results } from '../add/Results.tsx';
import { Ways } from '../add/Ways.tsx';
import { useDraft } from '../drafts.ts';
import { sumText } from '../home/amounts.ts';
import { copyYesterday } from '../journal.ts';
import { Button, SearchField, Sheet } from '../kit/index.ts';
import { ignoreDoubleTap } from '../kit/press.ts';
import { useLayer } from '../layer.ts';
import { useLive } from '../live.ts';
import { closeSheet, push, useNav } from '../nav.ts';

const PHRASE = '2 œufs, 150 g de riz et une tomate';

/**
 * La feuille d'ajout (partie 6). `entryId` : l'entrée que les aliments rejoignent, retenue dès le premier (J5).
 * `replaceLineId` : la même feuille choisit l'aliment d'une ligne déjà notée (J13).
 * `recipeId` : ouverte depuis une recette, elle n'y met que des aliments ; `replaceLineId` est alors une de ses lignes.
 */
export function AddSheet({ entryId, replaceLineId, recipeId }: { entryId?: number; replaceLineId?: number; recipeId?: number }) {
  // Une recette créée depuis une recherche s'ouvre par-dessus : deux feuilles empilées, deux brouillons.
  const [query, setQuery] = useDraft(recipeId ? 'draft.search.recipe' : 'draft.search', '');
  const [describing, setDescribing] = useState(false);
  const { id } = useLayer();
  const replacing = replaceLineId !== undefined;
  const title = replacing ? "Changer l'aliment" : 'Ajouter';
  const head = useRef<HTMLDivElement>(null);
  // La lettre tapée s'affiche d'abord, les résultats la rattrapent (partie 16 : moins de 100 ms par frappe).
  const asked = useDeferredValue(query);

  const onField = useEffectEvent((clear: boolean) => {
    const last = useNav.getState().layers.findLast((layer) => layer.kind === 'sheet' && layer.sheet.name === 'add');
    if (last && last.id !== id) return; // une autre feuille d'ajout la couvre
    if (clear) setQuery('');
    head.current!.querySelector('input')?.focus(); // dans le geste, sinon iOS range le clavier
  });
  useEffect(() => useField.subscribe((now, before) => onField(now.cleared !== before.cleared)), []);
  useLayoutEffect(() => {
    head.current!.closest('[role=dialog]')!.querySelector('[data-scroll]')!.scrollTop = 0;
  }, [asked]);

  // Dans le geste, sinon iOS n'ouvre pas le clavier. Ce qui est déjà tapé suit d'un champ à l'autre.
  const describe = (next: boolean) => {
    ignoreDoubleTap(); // « Décrire » et « Revenir à la recherche » se remplacent sous le doigt
    flushSync(() => setDescribing(next));
    head.current!.querySelector<HTMLElement>('input, textarea')!.focus();
  };

  if (describing)
    return (
      <Sheet
        title="Décrire"
        full
        header={
          <div ref={head}>
            <h2 className={styles.title}>Décris ton repas</h2>
            <textarea
              className={styles.phrase}
              aria-label="Décris ton repas"
              placeholder={PHRASE}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        }
        footer={<DescribeAction query={query} />}
      >
        <Describe onSearch={() => describe(false)} />
      </Sheet>
    );
  return (
    <Sheet
      title={title}
      full
      header={
        <div ref={head}>
          {replacing && <h2 className={styles.title}>{title}</h2>}
          <SearchField
            value={query}
            onChange={(text) => {
              unlock();
              setQuery(text);
            }}
            autoFocus
          />
        </div>
      }
      footer={
        <>
          <span role="status">
            {entryId && !replacing && <Count entryId={entryId} />}
            {recipeId && !replacing && <RecipeCount recipeId={recipeId} />}
          </span>
          <Button tone={replacing ? 'secondary' : 'primary'} onPress={closeSheet}>
            {replacing ? 'Annuler' : 'Terminé'}
          </Button>
        </>
      }
    >
      {!query && !recipeId && replaceLineId && (
        <Alternatives
          lineId={replaceLineId}
          onPick={(name) => {
            unlock();
            setQuery(name);
          }}
        />
      )}
      {!query && !recipeId && (
        <Ways
          onDescribe={() => describe(true)}
          {...(entryId && { entryId })} {...(replaceLineId && { replaceLineId })}
        />
      )}
      {!query && !entryId && !recipeId && <CopyYesterday />}
      <Results query={asked} replacing={replacing} foodsOnly={replacing || !!recipeId} {...(entryId && { entryId })} />
    </Sheet>
  );
}

/** « 3 aliments · 396 kcal », pour l'entrée en cours ; le toucher l'ouvre. */
function Count({ entryId }: { entryId: number }) {
  const view = useLive((db) => entryView(db, entryId), [entryId]);
  if (!view) return null;
  const { lines, kcal, kcal_unknown } = view.total;
  return (
    <Button
      tone="quiet"
      onPress={() => {
        closeSheet();
        push({ name: 'entry', entryId });
      }}
    >
      {lines} {plural(lines, 'aliment')} · {sumText(fmtKcal, kcal, kcal_unknown, lines)}
    </Button>
  );
}

/** Le même compte pour une recette : tout le plat. Le toucher y revient. */
function RecipeCount({ recipeId }: { recipeId: number }) {
  const view = useLive((db) => recipeView(db, recipeId), [recipeId]);
  if (!view?.lines.length) return null;
  const { lines, total } = view;
  return (
    <Button tone="quiet" onPress={closeSheet}>
      {lines.length} {plural(lines.length, 'aliment')} · {sumText(fmtKcal, total.kcal, total.kcal_unknown, lines.length)}
    </Button>
  );
}

function CopyYesterday() {
  const day = useNav((state) => state.day);
  const entries = useLive((db) => copyable(db, addDays(day, -1)), [day]);
  if (!entries) return null;
  return (
    <ActionList
      label="Copier d'hier"
      icon="copy"
      detail={`${entries} ${plural(entries, 'entrée')}`}
      onPress={() => {
        closeSheet();
        void copyYesterday(day);
      }}
    />
  );
}
