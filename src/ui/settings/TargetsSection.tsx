import { ageOn } from '../../core/estimate.ts';
import { fmt } from '../../core/format.ts';
import { lastWeighing, readBody } from '../../db/body.ts';
import { activeSetup } from '../../db/setups.ts';
import { targetOn } from '../../db/targets.ts';
import { Icon, List, Row } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { push, useNav } from '../nav.ts';
import { deltaText } from '../setups/match.ts';
import { Overview } from '../targets/Overview.tsx';
import { spokenTarget } from '../targets/spoken.ts';
import styles from './settings.module.css';

/** Les cibles, en tête (partie 6) : les mêmes nombres que l'écran Cibles, que la carte entière ouvre. */
export function TargetsSection() {
  const today = useNav((state) => state.today);
  const target = useLive((db) => targetOn(db, today), [today]);
  return (
    <button
      type="button"
      className={styles.targets}
      aria-label={target ? spokenTarget('Cibles', target) : target === null ? 'Cibles, à choisir' : 'Cibles'}
      onClick={() => push({ name: 'targets' })}
    >
      <span className={styles.head}>
        Cibles
        <span data-decor>
          <Icon name="next" size="1.1rem" />
        </span>
      </span>
      {target ? (
        <Overview kcal={target.kcal} macros={target} />
      ) : (
        <span className={styles.choose}>{target === null ? 'À choisir' : '\u00a0'}</span>
      )}
    </button>
  );
}

/** Ce dont les cibles découlent : le setup actif, le corps, l'estimation. */
export function PlanSection() {
  const today = useNav((state) => state.today);
  const found = useLive(
    async (db) => ({ setup: await activeSetup(db), body: await readBody(db), kg: (await lastWeighing(db, today))?.kg ?? null }),
    [today],
  );
  const { setup, body, kg = null } = found ?? {};
  const facts = [
    body?.height != null && `${fmt(body.height)}\u00a0cm`,
    kg !== null && `${fmt(kg, 1)}\u00a0kg`,
    body?.birth && `${ageOn(body.birth, today)}\u00a0ans`,
  ].filter(Boolean);
  return (
    <List label="Mon plan">
      <Row
        title="Mon objectif"
        icon="star"
        value={found && (setup?.name ?? 'Aucun')}
        detail={setup && (setup.goal ? deltaText(setup.delta) : 'Cibles tapées à la main')}
        onPress={() => push({ name: 'setups' })}
      />
      <Row
        title="Mon corps"
        icon="scale"
        value={found && !facts.length && 'À remplir'}
        detail={facts.join(' · ')}
        onPress={() => push({ name: 'estimate' })}
      />
      <Row
        title={setup ? 'Recalculer mes calories' : 'Estimer mes calories'}
        icon="flame"
        onPress={() => push({ name: 'estimate' })}
      />
    </List>
  );
}
