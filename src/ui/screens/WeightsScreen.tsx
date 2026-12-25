import { useState } from 'react';
import { flushSync } from 'react-dom';
import { dayLong } from '../../core/day.ts';
import { bodyGoal } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { weighings } from '../../db/progress.ts';
import { Button, List, Row, Screen, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import { GoalFields } from '../progress/body/GoalFields.tsx';
import { fmtFat } from '../progress/body/measure.ts';
import { LastWeighing } from '../progress/LastWeighing.tsx';
import { interrupted, WeighForm } from '../progress/WeighForm.tsx';
import { removeKg } from '../progress/weight.ts';
import { byMonth, capital, fmtKg, stepText } from '../progress/words.ts';

async function readAll(db: Db) {
  const list = await weighings(db);
  return { list, goal: await bodyGoal(db), fats: new Map(list.map(({ day, body_fat }) => [day, body_fat])) };
}

/** Toutes les pesées, la plus récente d'abord : à ajouter à une date, corriger ou retirer (S1, S13) ; et ce qui est visé (S25). */
export function WeightsScreen() {
  const today = useNav((state) => state.today);
  /** Le jour de la pesée ouverte, ou 'new'. */
  const [open, setOpen] = useState(interrupted);
  const read = useLive(readAll, []);
  const show = (which: string) => flushSync(() => setOpen(which));
  const close = () => setOpen(null);
  return (
    <Screen title="Pesées">
      {read && (
        <>
          <LastWeighing list={read.list} today={today} />
          {open === 'new' ? (
            <WeighForm label="Ajouter une pesée" day={today} kg={read.list.at(-1)?.kg ?? null} dated onDone={close} />
          ) : (
            <Button tone={open ? 'secondary' : 'primary'} icon="plus" wide onPress={() => show('new')}>
              Ajouter une pesée
            </Button>
          )}
          <GoalFields goal={read.goal} list={read.list} />
          {byMonth(read.list).map(({ month, rows }) => (
            <Section key={month} title={month}>
              <List label={month}>
                {rows.map(({ day, kg, before }) => {
                  const fat = read.fats.get(day);
                  return (
                    <Row
                      key={day}
                      title={capital(dayLong(day, day))}
                      value={fmtKg(kg)}
                      detail={before === null ? 'Première pesée' : stepText(kg, before)}
                      note={fat != null && `${fmtFat(fat)} de masse grasse`}
                      onPress={() => show(day)}
                      onDelete={() => void removeKg(day)}
                    >
                      {open === day && <WeighForm label="Corriger la pesée" day={day} kg={kg} dated correcting onDone={close} />}
                    </Row>
                  );
                })}
              </List>
            </Section>
          ))}
        </>
      )}
    </Screen>
  );
}
