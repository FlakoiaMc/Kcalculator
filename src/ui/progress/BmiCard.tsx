import { BMI_RANGE, bmiPlace, onScale } from '../../core/bodyGoal.ts';
import { fmt } from '../../core/format.ts';
import { Button, cx, Icon, Panel } from '../kit/index.ts';
import { push } from '../nav.ts';
import own from './Body.module.css';
import { gapText } from './body/measure.ts';
import styles from './Progress.module.css';

const RANGE = { min: fmt(BMI_RANGE.min, 1), max: fmt(BMI_RANGE.max, 1) };
const openBody = () => push({ name: 'estimate' });

/** L'IMC, situé sur son échelle : le repère en sauge, un point pour moi, l'écart en kilos (S24). La taille se corrige dans l'estimation. */
export function BmiCard({ kg, height }: { kg: number | null; height: number | null }) {
  const place = kg !== null && height !== null ? bmiPlace(kg, height) : null;
  const missing = [height === null && 'taille', kg === null && 'poids'].filter(Boolean).join(', ');
  const size = `Taille : ${height === null ? '?' : fmt(height)}\u00a0cm`;
  return (
    <Panel className={styles.half}>
      <h2 className={cx(styles.title, own.name)}>IMC</h2>
      <p className={styles.big}>{place ? fmt(place.bmi, 1) : '?'}</p>
      <Scale at={place && place.at} />
      {place ? (
        <>
          <div>
            {/* La ligne se coupe entre les deux, jamais dans « 18,5 à 25 ». */}
            <p className={cx(styles.tiny, own.repere)}>
              Repère : <span>{`de ${RANGE.min} à ${RANGE.max},`}</span> <span>{`soit de ${place.from} à ${place.to}\u00a0kg`}</span>
            </p>
            <p className={own.gap}>{gapText(place.gap)}</p>
          </div>
          <p className={styles.tiny}>L'IMC ne distingue pas le muscle de la graisse.</p>
          <div className={own.foot}>
            <button type="button" className={styles.link} aria-label={`${size}, modifier`} onClick={openBody}>
              {size}
              <Icon name="next" size="1rem" />
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={styles.tiny}>{`Il manque : ${missing}.`}</p>
          <div className={styles.foot}>
            <Button onPress={openBody}>Compléter</Button>
          </div>
        </>
      )}
    </Panel>
  );
}

/** De 15 à 35. Muette pour VoiceOver : l'IMC, le repère et l'écart se lisent autour. */
function Scale({ at }: { at: number | null }) {
  const [from, to] = [onScale(BMI_RANGE.min), onScale(BMI_RANGE.max)];
  const percent = (x: number) => `${100 * x}%`;
  return (
    <div className={own.scale} aria-hidden="true">
      <div className={own.track}>
        <span className={own.range} style={{ left: percent(from), width: percent(to - from) }} />
        {at !== null && <span className={own.here} style={{ left: percent(at) }} />}
      </div>
      <div className={own.ends}>
        <span style={{ left: percent(from) }}>{RANGE.min}</span>
        <span style={{ left: percent(to) }}>{RANGE.max}</span>
      </div>
    </div>
  );
}
