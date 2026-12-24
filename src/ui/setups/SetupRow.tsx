import { dayOf } from '../../core/day.ts';
import { fmtKcal } from '../../core/format.ts';
import { activateSetup, deleteSetup, duplicateSetup, type Setup } from '../../db/setups.ts';
import { Badge, MacroDots, Row } from '../kit/index.ts';
import { write } from '../live.ts';
import { openSheet, type MenuAction } from '../nav.ts';
import { spokenTarget } from '../targets/spoken.ts';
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

/** Un setup et ses quatre nombres ; le toucher l'active (C7, C8). */
export function SetupRow({ setup, active, onRename }: { setup: Setup; active: boolean; onRename: () => void }) {
  const { name, kcal, protein, carbs, fat } = setup;
  const menu: MenuAction[] = [
    { label: 'Dupliquer', icon: 'copy', run: () => duplicate(setup) },
    { label: 'Renommer', icon: 'edit', run: onRename },
  ];
  if (!active) menu.push({ label: 'Supprimer', icon: 'trash', run: () => confirmDelete(setup) });
  return (
    <Row
      title={name}
      tags={active && <Badge icon="check">Actif</Badge>}
      value={fmtKcal(kcal)}
      detail={<MacroDots protein={protein} carbs={carbs} fat={fat} />}
      spoken={spokenTarget(active ? `${name}, actif` : name, setup)}
      menu={menu}
      {...(!active && { onPress: () => void activate(setup) })}
    >
      {active && <p className={styles.note}>Active un autre setup pour supprimer celui-ci.</p>}
    </Row>
  );
}
