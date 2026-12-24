import { useDeferredValue, useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { addDays } from '../../core/day.ts';
import { fmtKcal, plural } from '../../core/format.ts';
import { copyable, entryView } from '../../db/journal.ts';
import { unlock, useField } from '../add/add.ts';
import styles from '../add/Add.module.css';
import { Alternatives } from '../add/Alternatives.tsx';
import { Results } from '../add/Results.tsx';
import { Ways } from '../add/Ways.tsx';
import { useDraft } from '../drafts.ts';
import { sumText } from '../home/amounts.ts';
import { copyYesterday } from '../journal.ts';
import { ActionRow, Button, List, SearchField, Sheet } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { closeSheet, push, useNav } from '../nav.ts';

/**
 * La feuille d'ajout (partie 6). `entryId` : l'entrée que les aliments rejoignent, retenue dès le premier (J5).
 * `replaceLineId` : la même feuille choisit l'aliment d'une ligne déjà notée (J13).
 */
export function AddSheet({ entryId, replaceLineId }: { entryId?: number; replaceLineId?: number }) {
  const [query, setQuery] = useDraft('draft.search', '');
  const replacing = replaceLineId !== undefined;
  const title = replacing ? "Changer l'aliment" : 'Ajouter';
  const head = useRef<HTMLDivElement>(null);
  // La lettre tapée s'affiche d'abord, les résultats la rattrapent (partie 16 : moins de 100 ms par frappe).
  const asked = useDeferredValue(query);

  const onField = useEffectEvent((clear: boolean) => {
    if (clear) setQuery('');
    head.current!.querySelector('input')!.focus(); // dans le geste, sinon iOS range le clavier
  });
  useEffect(() => useField.subscribe((now, before) => onField(now.cleared !== before.cleared)), []);
  useLayoutEffect(() => {
    head.current!.closest('[role=dialog]')!.querySelector('[data-scroll]')!.scrollTop = 0;
  }, [asked]);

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
          <span role="status">{entryId && !replacing && <Count entryId={entryId} />}</span>
          <Button tone={replacing ? 'secondary' : 'primary'} onPress={closeSheet}>
            {replacing ? 'Annuler' : 'Terminé'}
          </Button>
        </>
      }
    >
      {!query && replaceLineId && (
        <Alternatives
          lineId={replaceLineId}
          onPick={(name) => {
            unlock();
            setQuery(name);
          }}
        />
      )}
      {!query && <Ways {...(entryId && { entryId })} {...(replaceLineId && { replaceLineId })} />}
      {!query && !entryId && <CopyYesterday />}
      <Results query={asked} replacing={replacing} />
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

function CopyYesterday() {
  const day = useNav((state) => state.day);
  const entries = useLive((db) => copyable(db, addDays(day, -1)), [day]);
  if (!entries) return null;
  return (
    <List>
      <ActionRow
        label="Copier d'hier"
        icon="copy"
        detail={`${entries} ${plural(entries, 'entrée')}`}
        onPress={() => {
          closeSheet();
          void copyYesterday(day);
        }}
      />
    </List>
  );
}
