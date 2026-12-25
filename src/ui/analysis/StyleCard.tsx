import { addDays } from '../../core/day.ts';
import { enough, markers, style, type Period } from '../../core/diet.ts';
import { fmt, plural } from '../../core/format.ts';
import { dishAddress } from '../../core/picture.ts';
import type { Span } from '../../core/progress.ts';
import { vagueMeals, type lastPlate } from '../../db/diet.ts';
import { showError } from '../errors.ts';
import { Button, Icon } from '../kit/index.ts';
import { useDish } from '../library.ts';
import { currentDb } from '../live.ts';
import { openSheet, push } from '../nav.ts';
import { usePhoto } from '../photo/usePhoto.ts';
import { Plate } from '../picture/Plate.tsx';
import { usePicture } from '../picture/usePicture.ts';
import { datesText, shortDay } from '../progress/words.ts';
import styles from './Analysis.module.css';

const SPANS: readonly Span[] = [7, 30, 90];
type Shot = NonNullable<Awaited<ReturnType<typeof lastPlate>>>;

interface StyleCardProps {
  period: Period;
  /** Un repas de la période qui a une photo ; null : aucun. */
  plate: Shot | null;
  today: string;
  onSpan: (span: Span) => void;
}

/** La grande carte : la période, le style qu'elle dessine (S21) et ses repères (S22) ; sinon, ce qui manque pour le dire (S18). */
export function StyleCard({ period, plate, today, onSpan }: StyleCardProps) {
  const { span, days } = period;
  const state = enough(period);
  const dates = datesText(addDays(today, -span), addDays(today, -1), today);
  const choose = () =>
    openSheet({
      name: 'menu',
      title: 'Période',
      actions: SPANS.map((one) => ({ label: `${one} derniers jours`, icon: one === span ? 'check' : 'calendar', run: () => onSpan(one) })),
    });
  return (
    <section className={styles.style} aria-label="Ton style">
      {plate && <Corner {...plate} />}
      <div className={styles.head}>
        <button type="button" className={styles.when} aria-label={`Période : ${dates}`} onClick={choose}>
          <span>
            {dates}
            <Icon name="down" size="1em" />
          </span>
        </button>
        {state.ok ? (
          <h2 className={styles.name}>
            {style(period).map((part, i, all) => (
              <span key={part}>
                {part}
                {i < all.length - 1 && ', '}
              </span>
            ))}
          </h2>
        ) : (
          <h2 className={styles.lack}>{state.text}</h2>
        )}
        <p className={styles.counted}>
          {fmt(days.length)} {plural(days.length, 'jour')} {plural(days.length, 'compté')} sur{'\u00a0'}{span}
        </p>
      </div>
      {state.ok && <Nine period={period} />}
      {!state.ok && state.lacks === 'detail' && (
        <div>
          <Button tone="card" onPress={() => void openVague(days, today)}>
            Voir ces repas
          </Button>
        </div>
      )}
    </section>
  );
}

/** « 7 repères sur 9 » et ses neuf blocs ; les toucher ouvre la liste. */
function Nine({ period }: { period: Period }) {
  const all = markers(period);
  const reached = all.filter((marker) => marker.reached).length;
  return (
    <button type="button" className={styles.nine} onClick={() => push({ name: 'markers', span: period.span })}>
      <span className={styles.total}>
        {reached} {plural(reached, 'repère')} sur {all.length}
      </span>{' '}
      <span className={styles.see}>
        Voir les repères
        <Icon name="next" size="1em" />
      </span>
      <span className={styles.blocks} aria-hidden="true">
        {all.map(({ key }, i) => (
          <span key={key} className={i < reached ? styles.on : undefined} />
        ))}
      </span>
    </button>
  );
}

/** Au-delà, la feuille ne se lit plus : les premiers pèsent le plus, et les détailler suffit souvent. */
const VAGUE = 20;

/** Les repas pas détaillés, à ouvrir pour les décomposer (S18). */
async function openVague(days: readonly string[], today: string): Promise<void> {
  try {
    const meals = await vagueMeals(currentDb(), days);
    openSheet({
      name: 'menu',
      title: 'Repas pas détaillés',
      actions: meals.slice(0, VAGUE).map(({ id, day, time, title }) => ({
        label: `${title}, ${shortDay(day, today)} à ${time}`,
        icon: 'recipe',
        run: () => push({ name: 'entry', entryId: id }),
      })),
    });
  } catch (error) {
    showError(error);
  }
}

/** Une assiette de la période, qui déborde du coin de la carte. Absente ou illisible : rien à la place. */
function Corner({ photo, dish }: Shot) {
  const own = usePhoto(photo);
  const recipe = useDish(own ? null : dish);
  const url = usePicture([own, recipe?.photo && dishAddress(recipe.photo, 'medium')].filter((one) => !!one) as string[]);
  return url ? (
    <span className={styles.corner}>
      <Plate url={url} size={198} />
    </span>
  ) : null;
}
