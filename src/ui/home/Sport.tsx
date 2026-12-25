import { fmt, fmtKcal, plural } from '../../core/format.ts';
import type { TargetPeriod } from '../../db/targets.ts';
import type { Workout } from '../../db/workouts.ts';
import { List, Row, Section } from '../kit/index.ts';
import { openSheet } from '../nav.ts';
import { Family } from '../sport/Family.tsx';
import { workoutEffect } from './amounts.ts';
import { deleteWorkout } from './deleteWorkout.ts';

/** Les séances du jour et leurs calories brûlées (S7). `target` : la cible de ce jour, qui dit si le sport y est déjà compris (C20). */
export function Sport({ workouts, target }: { workouts: readonly Workout[]; target: TargetPeriod | null }) {
  if (!workouts.length) return null;
  return (
    <Section title="Sport">
      <List>
        {workouts.map(({ id, day, time, name, minutes, net_kcal }) => {
          const effect = workoutEffect(net_kcal, target);
          const spokenMinutes = minutes !== null && `${fmt(minutes)} ${plural(minutes, 'minute')}`;
          return (
            <Row
              key={id}
              leading={<Family name={name} />}
              title={name}
              value={fmtKcal(net_kcal)}
              detail={[time, minutes !== null && `${fmt(minutes)}\u00a0min`, effect].filter(Boolean).join(' · ')}
              spoken={[name, time, spokenMinutes, fmtKcal(net_kcal).replace('kcal', 'kilocalories'), effect].filter(Boolean).join(', ')}
              onPress={() => openSheet({ name: 'workout', day, workoutId: id })}
              onDelete={() => void deleteWorkout(id).catch(() => {})}
            />
          );
        })}
      </List>
    </Section>
  );
}
