import { dayOf } from '../../core/day.ts';
import type { SportMode, Week } from '../../core/estimate.ts';
import { activateSetup, deleteSetup, duplicateSetup, type Setup } from '../../db/setups.ts';
import { setSportMode } from '../../db/targets.ts';
import { Badge, Button, cx, IconButton } from '../kit/index.ts';
import { useLongPress } from '../kit/useLongPress.ts';
import { write } from '../live.ts';
import { openSheet, push, type MenuAction } from '../nav.ts';
import { Switch } from '../sport/Switch.tsx';
import { Overview } from '../targets/Overview.tsx';
import { spokenTarget } from '../targets/spoken.ts';
import { outdated } from './sport.ts';
import styles from './Setups.module.css';

const DOUBLE_TAP = 400;
let lockedUntil = 0;

/** L'activé monte en tête : un second toucher aussitôt tomberait sur un autre. */
async function activate({ id }: Setup): Promise<void> {
  if (performance.now() < lockedUntil) return;
  lockedUntil = Infinity;
  try {
    await write((tx) => activateSetup(tx, id, dayOf(new Date())));
  } catch {
    // write() a déjà montré l'erreur
  } finally {
    lockedUntil = performance.now() + DOUBLE_TAP;
  }
}

const setSport = ({ id }: Setup, mode: SportMode) => write((tx) => setSportMode(tx, id, mode, dayOf(new Date())));

/** write() montre l'erreur : rien d'autre à en faire ici. */
const quietly = (job: Promise<unknown>) => void job.catch(() => {});

const duplicate = ({ id }: Setup) => quietly(write((tx) => duplicateSetup(tx, id)));

const confirmDelete = ({ id, name }: Setup) =>
  openSheet({
    name: 'confirm',
    title: `Supprimer «\u00a0${name}\u00a0»\u00a0?`,
    text: 'Les jours passés gardent leur cible.',
    action: 'Supprimer',
    run: () => quietly(write((tx) => deleteSetup(tx, id))),
  });

interface SetupRowProps {
  setup: Setup;
  active: boolean;
  week: Week;
  onRename: () => void;
}

/** Un setup, une carte : l'actif en grand, entouré, avec son réglage du sport (C20) ; toucher un autre l'active (C7, C8). */
export function SetupRow({ setup, active, week, onRename }: SetupRowProps) {
  const { name, kcal, goal, sport_mode, estimate } = setup;
  const included = sport_mode === 'included';
  const menu: MenuAction[] = [
    { label: 'Dupliquer', icon: 'copy', run: () => duplicate(setup) },
    { label: 'Renommer', icon: 'edit', run: onRename },
  ];
  if (!active)
    menu.push(
      {
        label: included ? 'Ajouter chaque séance à ma cible' : 'Ma cible contient déjà mon sport',
        icon: 'sport',
        run: () => quietly(setSport(setup, included ? 'daily' : 'included')),
      },
      { label: 'Supprimer', icon: 'trash', run: () => confirmDelete(setup) },
    );
  const openMenu = () => openSheet({ name: 'menu', title: name, actions: menu });
  const longPress = useLongPress(openMenu);
  const main = (
    <>
      <span className={styles.name}>
        {name}
        {active && (
          <>
            {' '}
            <Badge icon="check">Actif</Badge>
          </>
        )}
      </span>
      <Overview kcal={kcal} macros={setup} size={active ? 'large' : 'small'} />
    </>
  );
  return (
    <li className={cx(styles.card, active && styles.active)}>
      {active ? (
        <div className={styles.main} {...longPress}>
          {main}
        </div>
      ) : (
        <button
          type="button"
          className={styles.main}
          aria-label={spokenTarget(name, setup)}
          onClick={() => void activate(setup)}
          {...longPress}
        >
          {main}
        </button>
      )}
      <span className={styles.more}>
        <IconButton label={`Plus : ${name}`} icon="more" onPress={openMenu} />
      </span>
      {active && (
        <div className={styles.below}>
          <Switch
            inset
            label="Ma cible contient déjà mon sport"
            checked={included}
            onChange={(yes) => setSport(setup, yes ? 'included' : 'daily')}
          />
          {outdated(estimate, sport_mode, week) && (
            <div className={styles.redo}>
              <p className={styles.note}>
                {included
                  ? 'Cette cible ne compte pas les sports de ta semaine type.'
                  : 'Cette cible compte encore les sports de ta semaine type.'}
              </p>
              <Button onPress={() => push({ name: 'estimate', fresh: true, ...(goal && { goal }) })}>Refaire l'estimation</Button>
            </div>
          )}
          <p className={styles.note}>Active un autre setup pour supprimer celui-ci.</p>
        </div>
      )}
    </li>
  );
}
