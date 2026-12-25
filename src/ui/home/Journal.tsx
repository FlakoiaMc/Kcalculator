import { fmt, fmtGrams, fmtKcal, plural } from '../../core/format.ts';
import { BLOCK_OF } from '../../core/gauge.ts';
import { SECTION_LABELS, sectionOf } from '../../core/meal.ts';
import { round } from '../../core/numbers.ts';
import { filtersFor } from '../../core/suggestions.ts';
import { SECTIONS, type Section } from '../../core/types.ts';
import type { AnalysisView } from '../../db/analysis.ts';
import type { EntryView } from '../../db/journal.ts';
import { useOnline } from '../entry/online.ts';
import { copyMenu, entryMenu } from '../copy/menu.ts';
import { copyYesterday, deleteEntry, noteAgain } from '../journal.ts';
import { Badge, Button, cx, Icon, IconButton, MacroIcons, MACROS, type IconName, type Macro } from '../kit/index.ts';
import { useLongPress } from '../kit/useLongPress.ts';
import { openSheet, push, useNav, type MenuAction } from '../nav.ts';
import { MealPicture, pastelOf } from '../picture/MealPicture.tsx';
import { openResults } from '../recipes/choice.ts';
import { sumText } from './amounts.ts';
import styles from './Home.module.css';
import { useMoment } from './useMoment.ts';
import { isWorking, waitingText } from './waiting.ts';

const spokenKcal = (x: number | null) =>
  x === null ? 'calories inconnues' : `${fmt(x)} ${plural(round(x), 'kilocalorie')}`;

interface JournalProps {
  /** Le jour affiché. */
  day: string;
  today: boolean;
  entries: readonly EntryView[];
  /** L'analyse de chaque entrée sans ligne. */
  waiting: ReadonlyMap<number, AnalysisView | null>;
  /** Combien de repas de la veille se copient (J34). */
  toCopy: number;
  /** Ce qui reste aujourd'hui, en calories (R22) ; null : pas de cible. Lu avec le jour : la rangée d'« Ajouter » arrive entière. */
  remaining: number | null;
}

/** Le jour en trois sections, chacune avec sa couleur, son total et son + (J9). Les entrées arrivent déjà dans l'ordre. */
export function Journal({ day, today, entries, waiting, toCopy, remaining }: JournalProps) {
  const now = useMoment();
  return (
    <div className={styles.journal}>
      {!entries.length && toCopy > 0 && (
        <Button tone="card" icon="copy" wide onPress={() => void copyYesterday(day)}>
          Copier d'hier
        </Button>
      )}
      {SECTIONS.map((section) => {
        const own = entries.filter(({ entry }) => sectionOf(entry.meal) === section);
        return <DaySection key={section} section={section} own={own} waiting={waiting} next={today && section === now} remaining={remaining} />;
      })}
    </div>
  );
}

interface DaySectionProps {
  section: Section;
  own: readonly EntryView[];
  waiting: JournalProps['waiting'];
  /** La section du moment : vide, elle propose de quoi la remplir (J34). */
  next: boolean;
  remaining: number | null;
}

function DaySection({ section, own, waiting, next, remaining }: DaySectionProps) {
  const title = SECTION_LABELS[section];
  const sum = (key: 'kcal' | 'kcal_unknown' | 'lines') => own.reduce((all, { total }) => all + total[key], 0);
  // Une entrée en attente compte pour une ligne inconnue : le total dit « au moins » (J19).
  const pending = own.filter(({ lines }) => !lines.length).length;
  const actions = copyMenu(own, title);
  const add = () => openSheet({ name: 'add', section });
  return (
    <section className={cx(styles.section, styles[section])}>
      <div className={styles.heading}>
        <span className={styles.sign} data-decor>
          <Icon name={BLOCK_OF[section] as IconName} size={23} />
        </span>
        <h2>{title}</h2>
        {own.length > 0 && (
          <span className={styles.total}>{sumText(fmtKcal, sum('kcal'), sum('kcal_unknown') + pending, sum('lines') + pending)}</span>
        )}
        {actions.length > 0 && <IconButton label={`Plus : ${title}`} icon="more" onPress={() => openSheet({ name: 'menu', title, actions })} />}
        <IconButton label={`Ajouter au ${title.toLowerCase()}`} icon="plus" tone="raised" onPress={add} />
      </div>
      {own.length > 0 && (
        <ul className={styles.meals}>
          {own.map((view) => (
            <MealCard key={view.entry.id} {...view} analysis={waiting.get(view.entry.id) ?? null} />
          ))}
        </ul>
      )}
      {!own.length && next && (
        <div className={styles.next}>
          <p>Rien noté</p>
          <div className={styles.choices}>
            <Button tone="primary" onPress={add}>
              Ajouter
            </Button>
            <RecipesFor section={section} remaining={remaining} />
          </div>
        </div>
      )}
    </section>
  );
}

/** « Recettes sous 920 kcal », au reste du jour ; sans cible ou sans reste, « Recettes » (J34, R22). */
function RecipesFor({ section, remaining }: { section: Section; remaining: number | null }) {
  const day = useNav((state) => state.today);
  const filters = filtersFor({ day, section, remaining });
  return (
    <Button tone="card" onPress={() => openResults(filters)}>
      {filters.fits ? `Recettes sous ${fmtKcal(remaining)}` : 'Recettes'}
    </Button>
  );
}

/** Un repas : son image, son nom, ses calories, ses macros. Un appui long ouvre ses actions (J15, J18, J22). */
function MealCard({ analysis, ...view }: EntryView & { analysis: AnalysisView | null }) {
  const { entry: { id, time, needs_review, photo_file }, title, total, lines, picture } = view;
  const online = useOnline();
  const state = lines.length ? '' : waitingText(analysis, online);
  const working = isWorking(state);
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
          <MealPicture picture={picture} lines={lines} pastel={pastelOf(id)} dimmed={working} />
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
              <span className={styles.facts}>
                <span className={styles.kcal}>
                  {kcal(fmtKcal)}
                  {needs_review === 1 && <Badge>≈</Badge>}
                </span>
                <span className={styles.macros}>
                  <MacroIcons texts={grams} />
                </span>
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
