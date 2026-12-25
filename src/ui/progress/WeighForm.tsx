import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BODY_LIMITS } from '../../core/estimate.ts';
import { roundTo } from '../../core/numbers.ts';
import { cx } from '../kit/cx.ts';
import { Button, DayField, IconButton, List, NumberInput, Panel } from '../kit/index.ts';
import { clearDraft, draftOf, saveDraft } from '../drafts.ts';
import { ignoreDoubleTap } from '../kit/press.ts';
import { useLayer } from '../layer.ts';
import { useNav } from '../nav.ts';
import { saveKg } from './weight.ts';
import styles from './Progress.module.css';

const { min, max } = BODY_LIMITS.kg;

/** Une pesée tapée et pas encore enregistrée (D4). `open` : le jour de celle qu'on corrige, ou 'new'. */
interface Typed {
  open: string;
  day: string;
  kg: number | null;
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

/** Une pesée (S1) : un grand nombre au dixième, clavier ouvert, et de quoi l'ajuster d'un cran. */
export function WeighForm({ label, day: start, kg: last, dated, correcting, onDone }: WeighFormProps) {
  const today = useNav((state) => state.today);
  const { leaving } = useLayer();
  const draft = dated ? WEIGHTS : PROGRESS;
  const open = correcting ? start : 'new';
  const [typed] = useState(() => {
    const found = draftOf(draft) as Typed | undefined;
    // « Poids du jour » : ce qui a été tapé hier n'en est plus un.
    return found?.open === open && (dated || found.day === start) ? found : { day: start, kg: last };
  });
  const [day, setDay] = useState(typed.day);
  const [kg, setKg] = useState(typed.kg);
  const [saving, setSaving] = useState(false);
  const form = useRef<HTMLDivElement>(null);
  const inBounds = (x: number) => roundTo(x, 1) >= min && roundTo(x, 1) <= max;
  const valid = kg !== null && inBounds(kg);

  // Encore dans le geste : c'est la condition d'iOS pour ouvrir le clavier.
  useLayoutEffect(() => {
    form.current!.scrollIntoView(); // en haut : le clavier couvrirait « Enregistrer »
    form.current!.querySelector('input')!.focus({ preventScroll: true });
  }, []);

  // Ouvert sans rien y taper, le formulaire n'est pas une saisie à retrouver.
  const touched = day !== start || kg !== last;
  useEffect(() => {
    if (leaving) return;
    if (touched) saveDraft(draft, { open, day, kg } satisfies Typed);
    else clearDraft(draft);
  }, [leaving, draft, open, day, kg, touched]);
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
      await saveKg(day, roundTo(kg!, 1), correcting ? start : undefined);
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
        {/* Sans bornes ici : hors d'elles, le champ se rangerait sur 30 ou 300 sans le dire. */}
        <NumberInput label={name} className={styles.giant} min={0} max={Infinity} decimals={1} optional value={kg} onChange={setKg} />
        {step('Plus', 'plus', 0.1)}
        <span className={styles.unit} aria-hidden="true">
          kg
        </span>
      </div>
      {dated && (
        <List>
          <DayField label="Date" value={day} onChange={setDay} />
        </List>
      )}
      {kg !== null && !valid && (
        <p className={styles.note} role="status">
          Entre {min} et {max}
          {'\u00a0'}kg.
        </p>
      )}
      {day > today && (
        <p className={styles.note} role="status">
          Choisis aujourd'hui ou un jour passé.
        </p>
      )}
      <div className={styles.actions}>
        <Button tone="quiet" onPress={close}>
          Fermer
        </Button>
        <Button tone="primary" disabled={!valid || day > today || saving} onPress={() => void save()}>
          Enregistrer
        </Button>
      </div>
    </>
  );
  return (
    <div ref={form} className={styles.form} role="dialog" aria-label={label}>
      {/* Sous une rangée, la carte est déjà là. */}
      {correcting ? <div className={cx(styles.weighing, styles.under)}>{content}</div> : <Panel className={styles.weighing}>{content}</Panel>}
    </div>
  );
}
