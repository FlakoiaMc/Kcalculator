import { useState } from 'react';
import { flushSync } from 'react-dom';
import { dayLong } from '../../core/day.ts';
import { BODY_LIMITS } from '../../core/estimate.ts';
import { goalWeight } from '../../db/body.ts';
import { weighings } from '../../db/progress.ts';
import { Button, List, Medallion, NumberField, Row, Screen, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import { LastWeighing } from '../progress/LastWeighing.tsx';
import { interrupted, WeighForm } from '../progress/WeighForm.tsx';
import { removeKg, setGoal } from '../progress/weight.ts';
import { byMonth, capital, fmtKg, stepText } from '../progress/words.ts';

/** Toutes les pesées, la plus récente d'abord : à ajouter à une date, corriger ou retirer (S1). */
export function WeightsScreen() {
  const today = useNav((state) => state.today);
  /** Le jour de la pesée ouverte, ou 'new'. */
  const [open, setOpen] = useState(interrupted);
  const read = useLive(async (db) => ({ list: await weighings(db), goal: await goalWeight(db) }), []);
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
          <List>
            <NumberField
              label="Poids visé"
              leading={<Medallion icon="scale" />}
              unit="kg"
              {...BODY_LIMITS.kg}
              decimals={1}
              optional
              value={read.goal}
              onChange={setGoal}
            />
          </List>
          {byMonth(read.list).map(({ month, rows }) => (
            <Section key={month} title={month}>
              <List label={month}>
                {rows.map(({ day, kg, before }) => (
                  <Row
                    key={day}
                    title={capital(dayLong(day, day))}
                    value={fmtKg(kg)}
                    detail={before === null ? 'Première pesée' : stepText(kg, before)}
                    onPress={() => show(day)}
                    onDelete={() => void removeKg(day)}
                  >
                    {open === day && <WeighForm label="Corriger la pesée" day={day} kg={kg} dated correcting onDone={close} />}
                  </Row>
                ))}
              </List>
            </Section>
          ))}
        </>
      )}
    </Screen>
  );
}
