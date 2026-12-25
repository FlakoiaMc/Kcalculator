import { useEffect, useState } from 'react';
import { hasKey, useHasKey } from '../../ai/key.ts';
import { AnswerError, readLabel } from '../../ai/answers.ts';
import { AiError, aiMessage, ask } from '../../ai/client.ts';
import { reducePhoto } from '../../ai/image.ts';
import { PER } from '../../core/foodForm.ts';
import addStyles from '../add/Add.module.css';
import { PhotoButton } from '../add/PhotoButton.tsx';
import { needsKey } from '../ai.ts';
import { useDraft } from '../drafts.ts';
import { showError } from '../errors.ts';
import { Button, Icon, Panel, Screen } from '../kit/index.ts';
import { addLabel, startForm } from '../label/add.ts';
import styles from '../label/Label.module.css';
import { fillForm, type LabelForm } from '../label/form.ts';
import { Form, formProblem } from '../label/Form.tsx';
import { heldPhoto, holdPhoto } from '../label/photo.ts';
import { currentDb } from '../live.ts';
import { back, goTab } from '../nav.ts';

const OFFLINE = "Pas de réseau. Recopie les valeurs de l'étiquette.";
const NO_KEY = "Sans clé Claude, l'étiquette se recopie à la main.";
const CUT = 'Lecture interrompue.';
const UNREADABLE = "Le tableau ne se lit pas. Reprends-le de plus près, bien à plat.";

interface LabelScreenProps {
  entryId?: number;
  replaceLineId?: number;
  /** Le produit scanné, à créer ou à corriger. */
  barcode?: string;
}

/** Lire une étiquette (I15). Hors file : on attend la réponse devant l'écran, et la fiche lue s'accepte avant de s'écrire. */
export function LabelScreen({ barcode, ...target }: LabelScreenProps) {
  const [photo, setPhoto] = useState(heldPhoto);
  const [form, setForm] = useDraft<LabelForm | null>('draft.label', null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  /** Lectures reprises : l'appli est passée derrière, iOS a coupé l'appel et la photo est restée. */
  const [resumed, setResumed] = useState(0);
  const [cut, setCut] = useState(false);
  /** Gardée après la lecture : la fiche se compare à l'étiquette. */
  const [seen, setSeen] = useState<Blob>();
  const keyed = useHasKey();

  useEffect(() => holdPhoto(), []);

  const typeByHand = async (why = '') => {
    try {
      const blank = await startForm(currentDb(), barcode);
      setPhoto(undefined);
      setNote(why);
      setForm(blank);
    } catch (error) {
      showError(error);
    }
  };

  useEffect(() => {
    if (!photo) {
      if (!form && !hasKey()) void typeByHand();
      else if (!form && !navigator.onLine) void typeByHand(OFFLINE);
      return;
    }
    if (cut) return;
    const call = new AbortController();
    let hidden = document.hidden;
    let ended = false;
    const again = () => setResumed((n) => n + 1);
    const onVisibility = () => {
      if (document.hidden) hidden = true;
      else if (ended) again();
    };
    document.addEventListener('visibilitychange', onVisibility);
    read(photo, barcode, call.signal)
      .then((result) => {
        if (call.signal.aborted) return;
        if (result === 'offline') {
          if (hidden) return document.hidden ? void (ended = true) : again();
          // Au réveil, le réseau tarde : la photo attend un geste plutôt que d'être perdue.
          return resumed ? setCut(true) : void typeByHand(OFFLINE);
        }
        setSeen(photo);
        setPhoto(undefined);
        if (typeof result === 'string') return setNote(result);
        setNote(result.note);
        setForm(result.form);
      })
      .catch((error) => {
        if (call.signal.aborted) return;
        setPhoto(undefined);
        showError(error);
      });
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      call.abort();
    };
  }, [photo, resumed, cut]);

  if (form) {
    const problem = formProblem(form);
    const accept = async () => {
      setSaving(true);
      try {
        await addLabel(form, { ...target, ...(barcode && { barcode }) });
      } catch {
        setSaving(false); // write() a déjà montré l'erreur ; la saisie reste
      }
    };
    return (
      <Screen
        title="Étiquette"
        footer={
          <>
            <p className={addStyles.problem} role="status">
              {problem}
            </p>
            <Button tone="primary" wide disabled={saving || !!problem} onPress={() => void accept()}>
              {target.replaceLineId ? 'Enregistrer' : 'Ajouter'}
            </Button>
          </>
        }
      >
        {seen && <Snapshot photo={seen} />}
        {!keyed && (
          <>
            <p className={`${styles.about} ${styles.quiet}`} role="status">
              {NO_KEY}
            </p>
            <Button tone="card" wide icon="key" onPress={() => goTab('settings')}>
              Ajouter une clé
            </Button>
          </>
        )}
        <Form form={form} note={note} onChange={setForm} />
      </Screen>
    );
  }

  if (photo)
    return (
      <Screen title="Étiquette">
        <Panel className={styles.stage}>
          <Snapshot photo={photo} />
          <p role="status" className={styles.lead}>
            {cut ? CUT : "Lecture de l'étiquette…"}
          </p>
        </Panel>
        {cut && (
          <>
            <Button tone="primary" wide icon="again" onPress={() => setCut(false)}>
              Reprendre
            </Button>
            <Button tone="card" wide icon="edit" onPress={() => void typeByHand()}>
              Saisir à la main
            </Button>
          </>
        )}
        <Button tone={cut ? 'quiet' : 'card'} wide onPress={back}>
          Annuler
        </Button>
      </Screen>
    );

  return (
    <Screen title="Étiquette">
      <Panel className={styles.stage}>
        <span className={styles.sign} data-decor>
          <Icon name="label" size={44} />
        </span>
        <p role="status" className={styles.lead}>
          {note || 'Cadre le tableau des valeurs nutritionnelles.'}
        </p>
      </Panel>
      <PhotoButton camera icon="camera" tone="primary" wide allow={needsKey} onPhoto={setPhoto}>
        {note ? 'Reprendre la photo' : "Prendre l'étiquette en photo"}
      </PhotoButton>
      <Button tone="card" wide icon="edit" onPress={() => void typeByHand()}>
        Saisir à la main
      </Button>
    </Screen>
  );
}

function Snapshot({ photo }: { photo: Blob }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(photo);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [photo]);
  return url ? <img className={styles.photo} src={url} alt="L'étiquette en photo" /> : null;
}

/** La fiche remplie, ou la phrase qui dit pourquoi elle ne l'est pas. */
async function read(
  photo: Blob,
  barcode: string | undefined,
  signal: AbortSignal,
): Promise<{ form: LabelForm; note: string } | string> {
  if (!navigator.onLine) return 'offline';
  let reduced: Blob;
  try {
    reduced = await reducePhoto(photo);
  } catch {
    return "Cette image ne s'ouvre pas. Reprends la photo.";
  }
  try {
    const label = readLabel((await ask('label', { photo: reduced }, signal)).json);
    if (label.statut === 'illisible') return UNREADABLE;
    const start = await startForm(currentDb(), barcode);
    const form = fillForm(start, label);
    const read = label.base === '100ml' ? 'ml' : 'g';
    const other = form.basis !== read;
    return {
      form,
      note: other
        ? `L'étiquette compte pour ${PER[read]}, la fiche pour ${PER[form.basis]} : vérifie les valeurs.`
        : "Compare avec l'étiquette avant d'ajouter.",
    };
  } catch (error) {
    if (error instanceof AiError) return error.reason === 'offline' ? 'offline' : aiMessage(error);
    if (error instanceof AnswerError) return "L'analyse n'a pas abouti.";
    throw error;
  }
}
