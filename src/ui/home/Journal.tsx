import { fmt, fmtGrams, fmtKcal, plural } from '../../core/format.ts';
import { MEAL_LABELS } from '../../core/meal.ts';
import { round } from '../../core/numbers.ts';
import { MEALS } from '../../core/types.ts';
import type { AnalysisView } from '../../db/analysis.ts';
import type { EntryView } from '../../db/journal.ts';
import { useOnline } from '../entry/online.ts';
import { copyMenu, entryMenu } from '../copy/menu.ts';
import { deleteEntry, noteAgain } from '../journal.ts';
import { Badge, Icon, IconButton, MacroIcons, MACROS, Section, type Macro } from '../kit/index.ts';
import { useLongPress } from '../kit/useLongPress.ts';
import { openSheet, push, type MenuAction } from '../nav.ts';
import { MealPicture } from '../photo/MealPicture.tsx';
import { sumText } from './amounts.ts';
import styles from './Home.module.css';
import { waitingText } from './waiting.ts';

const spokenKcal = (x: number | null) =>
  x === null ? 'calories inconnues' : `${fmt(x)} ${plural(round(x), 'kilocalorie')}`;

interface JournalProps {
  entries: readonly EntryView[];
  /** L'analyse de chaque entrée sans ligne. */
  waiting: ReadonlyMap<number, AnalysisView | null>;
}

/** Les entrées arrivent déjà dans l'ordre de J9 ; un repas sans entrée n'a pas d'intertitre. */
export function Journal({ entries, waiting }: JournalProps) {
  return (
    <div className={styles.journal}>
      {MEALS.map((meal) => {
        const own = entries.filter(({ entry }) => entry.meal === meal);
        const sum = (key: 'kcal' | 'kcal_unknown' | 'lines') => own.reduce((all, { total }) => all + total[key], 0);
        // Une entrée en attente compte pour une ligne inconnue : le total dit « au moins » (J19).
        const pending = own.filter(({ lines }) => !lines.length).length;
        const total = sumText(fmtKcal, sum('kcal'), sum('kcal_unknown') + pending, sum('lines') + pending);
        const title = MEAL_LABELS[meal];
        const actions = copyMenu(own, title);
        return (
          own.length > 0 && (
            <Section
              key={meal}
              title={title}
              aside={
                <span className={styles.aside}>
                  {total}
                  {actions.length > 0 && (
                    <IconButton label={`Plus : ${title}`} icon="more" onPress={() => openSheet({ name: 'menu', title, actions })} />
                  )}
                </span>
              }
            >
              <ul className={styles.meals}>
                {own.map((view) => (
                  <MealCard key={view.entry.id} {...view} analysis={waiting.get(view.entry.id) ?? null} />
                ))}
              </ul>
            </Section>
          )
        );
      })}
    </div>
  );
}

/** Un repas : son image, son nom, ses calories, ses macros. Un appui long ouvre ses actions (J15, J18, J22). */
function MealCard({ analysis, ...view }: EntryView & { analysis: AnalysisView | null }) {
  const { entry: { id, time, needs_review, photo_file }, title, total, lines } = view;
  const online = useOnline();
  const state = lines.length ? '' : waitingText(analysis, online);
  const working = state === 'Analyse en cours';
  const kcal = (unit: typeof fmtKcal) => sumText(unit, total.kcal, total.kcal_unknown, total.lines);
  const grams = Object.fromEntries(
    MACROS.map(({ key }) => [key, sumText(fmtGrams, total[key], total[`${key}_unknown`], total.lines)]),
  ) as Record<Macro, string>;
  // Une analyse pas encore faite n'a ni calories, ni « Noter à nouveau » (I12).
  const actions: MenuAction[] = [
    ...(lines.length ? [{ label: 'Noter à nouveau', icon: 'again' as const, run: () => void noteAgain(id) }, ...entryMenu(view)] : []),
    { label: 'Supprimer', icon: 'trash', run: () => void deleteEntry(id) },
  ];
  const openMenu = () => openSheet({ name: 'menu', title, actions });
  const longPress = useLongPress(openMenu);
  const spoken = [title, time, state || kcal(spokenKcal), needs_review && lines.length && 'quantités à vérifier'];
  return (
    <li className={styles.meal}>
      <button
        type="button"
        className={styles.press}
        aria-label={spoken.filter(Boolean).join(', ')}
        onClick={() => push({ name: 'entry', entryId: id })}
        {...longPress}
      >
        <span className={styles.picture}>
          <MealPicture photo={photo_file} lines={lines} dimmed={working} />
          {working && photo_file && <span className={styles.spinner} />}
        </span>
        <span className={styles.body}>
          <span className={styles.head}>
            <span className={styles.name}>{title}</span>
            <span className={styles.time}>{time}</span>
          </span>
          {state ? (
            <>
              <span className={styles.waiting}>{state}</span>
              <span className={styles.bones}>
                <span />
                <span />
              </span>
            </>
          ) : (
            <>
              <span className={styles.kcal}>
                <Icon name="flame" size="1.05em" />
                {kcal(fmtKcal)}
                {needs_review === 1 && <Badge>≈</Badge>}
              </span>
              <span className={styles.macros}>
                <MacroIcons texts={grams} />
              </span>
            </>
          )}
        </span>
      </button>
      <span className={styles.menu}>
        <IconButton label={`Plus : ${title}`} icon="more" onPress={openMenu} />
      </span>
    </li>
  );
}
