import type { ReactNode } from 'react';
import { ACTIVITIES, DAY_LINES, LEISURE_MET, MARGIN, metOf } from '../../core/activities.ts';
import { ageOn, type Estimate, type EstimateInput } from '../../core/estimate.ts';
import { fmt, fmtGrams, fmtKcal } from '../../core/format.ts';
import { monthsOn } from '../../core/nursing.ts';
import { Panel } from '../kit/index.ts';
import { goalOf } from './choice.ts';
import { fmtPace } from './pace.ts';
import styles from './Estimate.module.css';

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel className={styles.step!}>
      <h3>{title}</h3>
      {children}
    </Panel>
  );
}

/** « Voir le calcul » (C19) : chaque étape avec les nombres de l'utilisateur. `shown` : l'estimation affichée en bas. */
export function Steps({ input, result, shown }: { input: EstimateInput; result: Estimate; shown: Estimate }) {
  const { body, kg, today, week, proteinPerKg, fatPerKg } = input;
  const { bmr, milk, nap, dej, leisure } = result;
  const months = milk > 0 ? monthsOn(body.nursing!.birth!, today) : 0;
  const { delta } = goalOf(input.goal);
  const { kcal, protein, carbs, fat } = shown.target;
  const spread = dej * MARGIN;
  const floored = kcal !== result.target.kcal;
  return (
    <div className={styles.steps}>
      <Step title="1. Au repos">
        <p>
          {body.formula === 'katch'
            ? `370 + 21,6 × ${fmt(kg, 1)} kg × (1 − ${fmt(body.body_fat!, 1)} ÷ 100)`
            : `10 × ${fmt(kg, 1)} kg + 6,25 × ${fmt(body.height!)} cm − 5 × ${ageOn(body.birth!, today)} ans ${body.sex === 'male' ? '+ 5' : '− 161'}`}{'\u00a0'}
          = <strong>{fmtKcal(bmr)}</strong>
        </p>
      </Step>
      <Step title="2. Ta journée">
        {DAY_LINES.map(({ id, label, hours, met }) => (
          <p key={id}>
            {label} : {fmt(week.hours[id] ?? hours, 2)} h × {fmt(week.mets[id] ?? met, 2)}
          </p>
        ))}
        {week.sports.map(({ id, hours, pace }) => (
          <p key={id}>
            {ACTIVITIES.find((activity) => activity.id === id)!.label}
            {id === 'run' && pace && `, ${fmtPace(pace)} par km`} : {fmt(hours, 2)} h ÷ 7 jours × {fmt(metOf(id, pace), 2)}
          </p>
        ))}
        <p>
          Loisirs : {fmt(leisure, 2)} h × {fmt(LEISURE_MET, 1)}
        </p>
        <p>
          {fmt(nap * 24, 2)} ÷ 24 h = niveau d'activité (NAP) de <strong>{fixed3(nap)}</strong>
        </p>
      </Step>
      <Step title="3. Ta dépense">
        <p>
          {fmt(bmr)} × {fixed3(nap)}{'\u00a0'}= <strong>{fmtKcal(bmr * nap)}</strong>
        </p>
        {milk > 0 && (
          <p>
            Allaitement, enfant {months ? `de ${months}\u00a0mois` : "de moins d'un mois"} : + {fmt(milk)}{'\u00a0'}= <strong>{fmtKcal(dej)}</strong>
          </p>
        )}
        <p>
          À {fmt(MARGIN * 100)} % près : entre {fmt(dej - spread)} et {fmtKcal(dej + spread)}
        </p>
      </Step>
      <Step title="4. Ton objectif">
        <p>
          {goalOf(input.goal).label}, {delta > 0 && '+'}
          {fmt(delta * 100)} %{milk > 0 && ' hors lait'} : <strong>{fmtKcal(result.target.kcal)}</strong>
        </p>
        {floored && (
          <p>
            Ramené à ta dépense au repos : <strong>{fmtKcal(kcal)}</strong>
          </p>
        )}
      </Step>
      <Step title="5. Tes macros">
        <p>
          Protéines : {fmt(kg, 1)} kg × {fmt(proteinPerKg, 2)}{'\u00a0'}= <strong>{fmtGrams(protein)}</strong>
        </p>
        <p>
          Lipides : {fmt(kg, 1)} kg × {fmt(fatPerKg, 2)}{'\u00a0'}= <strong>{fmtGrams(fat)}</strong>
        </p>
        <p>
          Glucides : ({fmt(kcal)} − 4 × {protein} − 9 × {fat}) ÷ 4{'\u00a0'}= <strong>{fmtGrams(carbs)}</strong>
        </p>
      </Step>
    </div>
  );
}

/** Trois décimales, zéros compris : « 1,250 » (C19). */
const fixed3 = (x: number) => x.toFixed(3).replace('.', ',');
