import { useState } from 'react';
import { ACTIVITIES, DAY_LINES, LEISURE_MET, PACE } from '../../core/activities.ts';
import type { SportMode, Week, WeekSport } from '../../core/estimate.ts';
import { fmt } from '../../core/format.ts';
import { ActionRow, IconButton, List, NumberField, Row, SearchField, Section, Stepper, StepperField } from '../kit/index.ts';
import { snap, stepBy } from './choice.ts';
import { fmtPace, nextPace, parsePace } from './pace.ts';
import { findSports } from './sports.ts';
import styles from './Estimate.module.css';

const QUARTER = 0.25;
const IN_DAY = { min: 0, max: 24 };
const IN_WEEK = { min: QUARTER, max: 100 };
const MET = { min: 0.9, max: 20 };

/** Une valeur tapée entre deux crans : le refus fait revenir le champ sur celle qui est gardée. */
export function sendSnapped(x: number, step: number, send: (x: number) => void): unknown {
  const kept = snap(x, step);
  send(kept);
  return kept === x ? undefined : Promise.reject(new Error('arrondi'));
}

interface WeekSectionProps {
  week: Week;
  /** Heures restantes, calculées. */
  leisure: number;
  sportMode: SportMode;
  onChange: (week: Week) => void;
}

/** La semaine type, ses sports et ses MET (C11, C12). */
export function WeekSection({ week, leisure, sportMode, onChange }: WeekSectionProps) {
  const [advanced, setAdvanced] = useState(false);
  const setMet = (id: string, usual: number, met: number) => {
    const { [id]: _, ...others } = week.mets;
    onChange({ ...week, mets: met === usual ? others : { ...others, [id]: met } });
  };
  return (
    <>
      <Section title="Semaine type" aside="heures par jour">
        <div className={styles.stack}>
          <List>
            {DAY_LINES.map(({ id, label, hours }) => (
              <StepperField
                key={id}
                label={label}
                {...IN_DAY}
                value={week.hours[id] ?? hours}
                step={stepBy(QUARTER, IN_DAY)}
                onChange={(x) => sendSnapped(x, QUARTER, (kept) => onChange({ ...week, hours: { ...week.hours, [id]: kept } }))}
              />
            ))}
            <Row title="Loisirs" detail={"Le reste, jusqu'à 24\u00a0h"} value={`${fmt(leisure, 2)}\u00a0h`} />
          </List>
          <p className={styles.help}>Une journée moyenne, hors sport. Compte tes heures à toi : les loisirs s'ajustent.</p>
        </div>
      </Section>
      <Section title="Sports" aside="heures par semaine">
        <div className={styles.stack}>
          <Sports sports={week.sports} onChange={(sports) => onChange({ ...week, sports })} />
          {sportMode === 'daily' && (
            <p className={styles.help}>
              Ces sports n'entrent pas dans ce calcul : ton setup ajoute chaque séance le jour où tu la notes.
            </p>
          )}
        </div>
      </Section>
      <div className={styles.stack}>
        <List>
          <ActionRow
            label={advanced ? 'Masquer les réglages avancés' : 'Avancé'}
            icon={advanced ? 'close' : 'settings'}
            onPress={() => setAdvanced(!advanced)}
          />
          {advanced &&
            DAY_LINES.map(({ id, label, met }) => (
              <NumberField
                key={id}
                label={label}
                unit="MET"
                {...MET}
                value={week.mets[id] ?? met}
                onChange={(x) => x !== null && setMet(id, met, x)}
              />
            ))}
        </List>
        {advanced && (
          <p className={styles.help}>
            Le MET dit combien une activité dépense par rapport au repos, qui vaut 1. Les loisirs comptent {fmt(LEISURE_MET, 1)}.
          </p>
        )}
      </div>
    </>
  );
}

function Sports({ sports, onChange }: { sports: readonly WeekSport[]; onChange: (sports: WeekSport[]) => void }) {
  const [query, setQuery] = useState('');
  const found = findSports(query, sports.map(({ id }) => id));
  const change = (next: WeekSport) => onChange(sports.map((sport) => (sport.id === next.id ? next : sport)));
  return (
    <div className={styles.stack}>
      {sports.length > 0 && (
        <List label="Sports de la semaine">
          {sports.map((sport) => {
            const { label } = ACTIVITIES.find(({ id }) => id === sport.id)!;
            return (
              <Row key={sport.id} title={label} onDelete={() => onChange(sports.filter(({ id }) => id !== sport.id))}>
                <div className={styles.sport}>
                  <Stepper
                    label={`${label}, heures par semaine`}
                    {...IN_WEEK}
                    value={sport.hours}
                    step={stepBy(QUARTER, IN_WEEK)}
                    onChange={(x) => sendSnapped(x, QUARTER, (hours) => change({ ...sport, hours: Math.max(hours, QUARTER) }))}
                  />
                  {sport.id === 'run' && <PaceField pace={sport.pace ?? PACE.usual} onChange={(pace) => change({ ...sport, pace })} />}
                </div>
              </Row>
            );
          })}
        </List>
      )}
      <SearchField label="Ajouter un sport" value={query} onChange={setQuery} />
      {found.length > 0 && (
        <List label="Sports trouvés">
          {found.map(({ id, label, category }) => (
            <ActionRow
              key={id}
              label={label}
              icon="plus"
              detail={category}
              onPress={() => {
                onChange([...sports, { id, hours: 1, ...(id === 'run' && { pace: PACE.usual }) }]);
                setQuery('');
              }}
            />
          ))}
        </List>
      )}
      {query.trim() && !found.length && <p className={styles.help}>Rien pour “{query.trim()}”.</p>}
    </div>
  );
}

/** Minutes et secondes par kilomètre (C12). */
export function PaceField({ pace, onChange }: { pace: number; onChange: (pace: number) => void }) {
  const [text, setText] = useState<string>();
  const button = (name: string, icon: 'minus' | 'plus', next: number | null) => (
    <IconButton label={name} icon={icon} tone="fill" disabled={next === null} onPress={() => next !== null && onChange(next)} />
  );
  return (
    <div role="group" aria-label="Allure">
      <p className={styles.caption}>Allure, en minutes par km, de {fmtPace(PACE.min)} à {fmtPace(PACE.max)}</p>
      <div className={styles.pace}>
        {button('Moins', 'minus', nextPace(pace, -1))}
        <input
          aria-label="Allure, minutes par km"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          value={text ?? fmtPace(pace)}
          onFocus={({ target }) => target.select()}
          onChange={({ target }) => {
            setText(target.value);
            const next = parsePace(target.value);
            if (next !== null) onChange(next);
          }}
          onBlur={() => setText(undefined)}
          onKeyDown={({ key, currentTarget }) => key === 'Enter' && currentTarget.blur()}
        />
        {button('Plus', 'plus', nextPace(pace, 1))}
      </div>
    </div>
  );
}
