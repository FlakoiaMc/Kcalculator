import { useLayoutEffect, useRef, useState } from 'react';
import { Control, Excluded, resetRules, Rules } from '../dish/Fodmap.tsx';
import styles from '../dish/Fodmap.module.css';
import { shownOf } from '../dish/shown.ts';
import { Button, IconButton, SearchField, Section, Sheet } from '../kit/index.ts';
import { ignoreDoubleTap } from '../kit/press.ts';
import { useDish, useLibrary } from '../library.ts';
import { closeSheet } from '../nav.ts';

/**
 * Le contrôle low FODMAP d'une recette, ingrédient par ingrédient, puis les aliments toujours écartés (R16) ; sans recette, eux seuls.
 * « Modifier » : la liste entière, à la même place.
 */
export function FodmapSheet({ dish: ref, adapted = false }: { dish?: string; adapted?: boolean }) {
  const { tables, choices } = useLibrary();
  const dish = useDish(ref ?? null);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const head = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    head.current!.closest('[role=dialog]')!.querySelector('[data-scroll]')!.scrollTop = 0;
  }, [editing, query]);
  const show = (list: boolean) => {
    ignoreDoubleTap(); // une autre rangée vient sous le doigt
    setQuery('');
    setEditing(list);
  };
  const check = dish && shownOf(dish, adapted).check;

  if (editing && tables)
    return (
      <Sheet
        title="Modifier la liste"
        full
        header={
          <div ref={head} className={styles.head}>
            <div className={styles.titled}>
              <h2>Modifier la liste</h2>
            </div>
            <SearchField value={query} onChange={setQuery} />
          </div>
        }
        footer={
          <>
            <Button tone="quiet" disabled={!Object.keys(choices).length} onPress={() => void resetRules(choices).catch(() => {})}>
              Revenir à la liste d'origine
            </Button>
            <Button tone="primary" onPress={() => show(false)}>
              Terminé
            </Button>
          </>
        }
      >
        <p className={styles.note}>Allumé, un aliment passe. Éteint, il écarte la recette, même en petite quantité.</p>
        <Rules rules={tables.fodmap} choices={choices} query={query} />
      </Sheet>
    );
  return (
    <Sheet
      title="Low FODMAP"
      header={
        <div ref={head} className={styles.titled}>
          <h2>Low FODMAP</h2>
          <IconButton label="Fermer" icon="close" tone="top" onPress={closeSheet} />
        </div>
      }
    >
      {check && <Control check={check} />}
      {tables && (
        <Section
          title="Toujours écartés"
          aside={
            <span className={styles.edit}>
              <Button small tone="quiet" label="Modifier la liste" onPress={() => show(true)}>
                Modifier
              </Button>
            </span>
          }
        >
          <Excluded tables={tables} choices={choices} />
        </Section>
      )}
      <p className={styles.note}>
        Même en petite quantité. Cette liste est générale : ta tolérance se règle avec un médecin ou un diététicien.
      </p>
    </Sheet>
  );
}
