import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BODY_LIMITS } from '../../core/estimate.ts';
import { roundTo } from '../../core/numbers.ts';
import { fatOn } from '../../db/body.ts';
import { cx } from '../kit/cx.ts';
import { Button, DayField, IconButton, NumberField, NumberInput, Panel } from '../kit/index.ts';
import { clearDraft, draftOf, saveDraft } from '../drafts.ts';
import { ignoreDoubleTap } from '../kit/press.ts';
import { useLayer } from '../layer.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import { saveKg } from './weight.ts';
import styles from './Progress.module.css';

/** Sans bornes dans les champs : hors d'elles, ils se rangeraient sur 30 ou 300 sans le dire. */
const ANY = { min: 0, max: Infinity, decimals: 1, optional: true } as const;
type Range = { min: number; max: number };
const inside = (x: number, { min, max }: Range) => roundTo(x, 1) >= min && roundTo(x, 1) <= max;

/** Une pesée tapée et pas encore enregistrée (D4). `open` : le jour de celle qu'on corrige, ou 'new'. */
interface Typed {
  open: string;
  day: string;
  kg: number | null;
  /** Masse grasse, en %. Absente : pas touchée ; null : vidée (S25). */
  fat?: number | null | undefined;
}
const WEIGHTS = 'draft.weighing';
const PROGRESS = 'draft.weighing.today';

/** Dans Pesées, le formulaire à rouvrir. */
export const interrupted = (): string | null => (draftOf(WEIGHTS) as Typed | undefined)?.open ?? null;

interface WeighFormProps {
  /** « Peser », « Ajouter une pesée », « Corriger la pesée ». */
  label: string;
  day: string;
  /** Prérempli par la dernière pesée, ou celle qu'on corrige ; null : jamais pesé. */
  kg: number | null;
  /** Laisse choisir la date. */
  dated?: boolean;
  /** Corrige la pesée de `day`, qu'un changement de date déplace. */
  correcting?: boolean;
  onDone: () => void;
}

/** Une pesée (S1) : un grand nombre au dixième, clavier ouvert, et de quoi l'ajuster d'un cran. Dessous, une masse grasse, facultative (S25). */
export function WeighForm({ label, day: start, kg: last, dated, correcting, onDone }: WeighFormProps) {
  const today = useNav((state) => state.today);
  const { leaving } = useLayer();
  const draft = dated ? WEIGHTS : PROGRESS;
  const open = correcting ? start : 'new';
  const [typed] = useState((): Omit<Typed, 'open'> => {
    const found = draftOf(draft) as Typed | undefined;
    // « Poids du jour » : ce qui a été tapé hier n'en est plus un.
    return found?.open === open && (dated || found.day === start) ? found : { day: start, kg: last };
  });
  const [day, setDay] = useState(typed.day);
  const [kg, setKg] = useState(typed.kg);
  const [fat, setFat] = useState(typed.fat);
  // Pas touchée, c'est celle que la pesée corrigée ou remplacée portait déjà : elle se voit, et elle reste.
  const known = useLive((db) => fatOn(db, correcting ? start : day), [correcting, start, day]);
  const shownFat = fat === undefined ? (known ?? null) : fat;
  const [saving, setSaving] = useState(false);
  const form = useRef<HTMLDivElement>(null);
  const inBounds = (x: number) => inside(x, BODY_LIMITS.kg);
  const valid = kg !== null && inBounds(kg);
  const fatValid = shownFat === null || inside(shownFat, BODY_LIMITS.body_fat);

  // Encore dans le geste : c'est la condition d'iOS pour ouvrir le clavier.
  useLayoutEffect(() => {
    ignoreDoubleTap(); // sous le doigt vient « Fermer »
    form.current!.scrollIntoView(); // en haut : le clavier couvrirait « Enregistrer »
    form.current!.querySelector('input')!.focus({ preventScroll: true });
  }, []);

  // Ouvert sans rien y taper, le formulaire n'est pas une saisie à retrouver.
  const touched = day !== start || kg !== last || fat !== undefined;
  useEffect(() => {
    if (leaving) return;
    if (touched) saveDraft(draft, { open, day, kg, fat } satisfies Typed);
    else clearDraft(draft);
  }, [leaving, draft, open, day, kg, fat, touched]);
  // Enregistré, fermé ou quitté exprès, rien ne revient ; dès la fermeture, car l'écran se rouvre avant la fin de sa sortie.
  useEffect(() => (leaving ? undefined : () => clearDraft(draft)), [leaving, draft]);

  const nudge = (by: number) => {
    // Le champ range d'abord ce qui est tapé : gardé ouvert, il montrerait encore l'ancien nombre.
    form.current!.querySelector('input')!.blur();
    setKg((old) => old && roundTo(old + by, 1));
  };
  const step = (name: string, icon: 'minus' | 'plus', by: number) => (
    <IconButton label={name} icon={icon} tone="fill" disabled={kg === null || !inBounds(kg + by)} onPress={() => nudge(by)} />
  );

  const close = () => {
    ignoreDoubleTap(); // sous le bouton, il y a une autre pesée
    onDone();
  };
  const save = async () => {
    setSaving(true);
    try {
      await saveKg(day, roundTo(kg!, 1), { from: correcting ? start : undefined, body_fat: fat && roundTo(fat, 1) });
      close();
    } catch {
      setSaving(false); // write() a déjà montré l'erreur ; la saisie reste
    }
  };
  const name = dated ? 'Poids' : 'Poids du jour';
  const content = (
    <>
      {!correcting && <h2 className={styles.title}>{dated ? label : name}</h2>}
      <div className={styles.weigh}>
        {step('Moins', 'minus', -0.1)}
        <NumberInput label={name} className={styles.giant} {...ANY} value={kg} onChange={setKg} />
        {step('Plus', 'plus', 0.1)}
        <span className={styles.unit} aria-hidden="true">
          kg
        </span>
      </div>
      <ul className={styles.date}>
        <NumberField label="Masse grasse" unit="%" {...ANY} value={shownFat} onChange={setFat} />
        {dated && <DayField label="Date" value={day} onChange={setDay} />}
      </ul>
      {kg !== null && !valid && <Bounds {...BODY_LIMITS.kg} unit="kg" />}
      {!fatValid && <Bounds {...BODY_LIMITS.body_fat} unit="%" />}
      {day > today && (
        <p className={styles.note} role="status">
          Choisis aujourd'hui ou un jour passé.
        </p>
      )}
      <div className={styles.actions}>
        <Button tone="quiet" onPress={close}>
          Fermer
        </Button>
        <Button tone="primary" disabled={!valid || !fatValid || day > today || saving} onPress={() => void save()}>
          Enregistrer
        </Button>
      </div>
    </>
  );
  return (
    <div ref={form} className={styles.form} role="dialog" aria-label={label}>
      {correcting ? <div className={cx(styles.weighing, styles.inside)}>{content}</div> : <Panel className={styles.weighing}>{content}</Panel>}
    </div>
  );
}

function Bounds({ min, max, unit }: Range & { unit: string }) {
  return (
    <p className={styles.note} role="status">
      Entre {min} et {max}
      {'\u00a0'}
      {unit}.
    </p>
  );
}
