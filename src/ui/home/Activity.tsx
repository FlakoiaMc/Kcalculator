import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { fmt, fmtKcal, plural } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import type { TargetPeriod } from '../../db/targets.ts';
import { setWater } from '../../db/water.ts';
import type { Workout } from '../../db/workouts.ts';
import { Button, Icon, NumberInput, Panel, useEcho } from '../kit/index.ts';
import { write } from '../live.ts';
import { openSheet } from '../nav.ts';
import { Family } from '../sport/Family.tsx';
import { GLASSES, noteWater } from '../sport/note.ts';
import { workoutEffect } from './amounts.ts';
import styles from './Home.module.css';

interface ActivityProps {
  day: string;
  workouts: readonly Workout[];
  target: TargetPeriod | null;
  /** L'eau du jour, en ml. */
  water: number;
}

/** Page 3 : ce qui se dépense (S7) et ce qui se boit (S9). */
export function Activity({ day, workouts, target, water }: ActivityProps) {
  const burned = workouts.reduce((sum, { net_kcal }) => sum + net_kcal, 0);
  const minutes = workouts.reduce((sum, workout) => sum + (workout.minutes ?? 0), 0);
  const included = target?.sport_mode === 'included';
  const effect = burned > 0 && (included ? 'Déjà comptées dans ta cible.' : workoutEffect(burned, target));
  return (
    <>
      <Panel className={styles.fact}>
        <span className={styles.badge}>
          <Icon name="dumbbell" size={26} />
        </span>
        <div className={styles.figures}>
          <div className={styles.number}>{fmt(burned)}</div>
          <div className={styles.caption}>
            {plural(round(burned), 'kcal brûlée')} au sport
            {minutes > 0 && `, en ${fmt(minutes)}\u00a0min`}
          </div>
          {effect && <div className={styles.caption}>{effect}</div>}
        </div>
        <div className={styles.choices}>
          {/* Deux au plus : toutes sont dans la liste « Sport », plus bas. */}
          {workouts.slice(-2).map(({ id, name, minutes: length, net_kcal }) => {
            const size = length === null ? fmtKcal(net_kcal) : `${fmt(length)}\u00a0min`;
            return (
              <Button key={id} label={`Modifier la séance, ${name}, ${size}`} onPress={() => openSheet({ name: 'workout', day, workoutId: id })}>
                <span className={styles.session}>
                  <Family name={name} />
                  {size}
                </span>
              </Button>
            );
          })}
          {/* Le + de l'accueil se nomme déjà « Ajouter ». */}
          <Button label={workouts.length ? 'Ajouter une séance' : 'Noter une séance'} onPress={() => openSheet({ name: 'workout', day })}>
            {workouts.length ? 'Ajouter' : 'Noter une séance'}
          </Button>
        </div>
      </Panel>
      <Water key={day} day={day} ml={water} />
    </>
  );
}

/** L'eau du jour, en litres : trois verres d'un toucher, et le nombre se modifie. */
function Water({ day, ml }: { day: string; ml: number }) {
  const place = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [shown, change] = useEcho<number | null>(ml / 1000, (litres) =>
    write((db) => setWater(db, day, round((litres ?? 0) * 1000))),
  );
  const edit = () => {
    flushSync(() => setEditing(true));
    place.current!.querySelector('input')!.focus(); // dans le geste, sinon iOS n'ouvre pas le clavier
  };
  return (
    <Panel className={styles.fact}>
      <span className={styles.badge} data-water data-decor>
        <Icon name="drop" size={26} />
      </span>
      <div ref={place} className={styles.figures} onBlur={() => setEditing(false)}>
        {editing ? (
          <NumberInput label="Eau, en litres" className={styles.input} value={shown} onChange={change} decimals={2} min={0} max={20} />
        ) : (
          <button type="button" className={styles.number} aria-label={`Eau, ${fmt(shown ?? 0, 2)} l, modifier`} onClick={edit}>
            {fmt(shown ?? 0, 2)}
            {'\u00a0'}l
          </button>
        )}
        <div className={styles.caption}>d'eau bue</div>
      </div>
      <div className={styles.choices}>
        {GLASSES.map((cl) => (
          <Button key={cl} label={`Ajouter ${cl}\u00a0cl d'eau`} onPress={() => void noteWater(day, cl).catch(() => {})}>
            +{'\u00a0'}{cl}{'\u00a0'}cl
          </Button>
        ))}
      </div>
    </Panel>
  );
}
