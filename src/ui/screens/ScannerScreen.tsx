import { useEffect, useRef, useState } from 'react';
import { normalizeBarcode } from '../../core/barcode.ts';
import type { Db } from '../../db/db.ts';
import { prepareReader, readCode } from '../../scan/decode.ts';
import { showError } from '../errors.ts';
import { hide } from '../kit/hide.ts';
import { Button, Card, EmptyState, Screen } from '../kit/index.ts';
import { useLayer } from '../layer.ts';
import { addScanned, leaveScanner, replaceWith } from '../scan/add.ts';
import { Panel } from '../scan/Panel.tsx';
import { Result } from '../scan/Result.tsx';
import { TypeCode } from '../scan/TypeCode.tsx';
import { useCamera, useVisible } from '../scan/useCamera.ts';
import styles from '../scan/Scan.module.css';

type Open = { kind: 'typing' } | { kind: 'code'; code: string };

/** Lire un code-barres (P1). `entryId` : l'entrée à compléter. `replaceLineId` : la ligne dont on change l'aliment. */
export function ScannerScreen({ replaceLineId }: { entryId?: number; replaceLineId?: number }) {
  const { id, top, leaving } = useLayer();
  const visible = useVisible();
  const [open, setOpen] = useState<Open>();
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);

  // La photo se lit aussi sans caméra : le lecteur se charge dès l'arrivée.
  useEffect(() => void prepareReader().catch(showError), []);
  useEffect(() => {
    // Annuler l'appareil photo d'iOS n'envoie que cet événement, que React ne connaît pas.
    const input = file.current!;
    const cancel = () => setPicking(false);
    input.addEventListener('cancel', cancel);
    return () => input.removeEventListener('cancel', cancel);
  }, []);

  /** La dernière image reste sous la fiche quand la caméra s'arrête. */
  const freeze = () => {
    const [from, to] = [video.current!, still.current!];
    if (!from.videoWidth) return;
    [to.width, to.height] = [from.videoWidth, from.videoHeight];
    to.getContext('2d')!.drawImage(from, 0, 0);
  };
  const show = (next: Open) => {
    freeze();
    setNote('');
    setOpen(next);
  };
  const onRead = (raw: string) => {
    const code = normalizeBarcode(raw);
    if (code) show({ kind: 'code', code });
  };
  const camera = useCamera(video, top && !leaving && visible && !open && !picking, onRead);

  const readPhoto = async (photo: File | undefined) => {
    if (!photo) return setPicking(false);
    setNote('Lecture de la photo…');
    try {
      const raw = await readCode(photo);
      if (raw) onRead(raw);
      else setNote('Aucun code lu sur cette photo. Rapproche-toi, ou tape le code.');
    } catch (error) {
      setNote('');
      showError(error);
    } finally {
      setPicking(false);
    }
  };

  const during = async (job: () => Promise<void>) => {
    setSaving(true);
    try {
      await job();
    } catch {
      // write() a déjà montré l'erreur ; la fiche reste
    } finally {
      setSaving(false);
    }
  };
  const add = (addLine: (tx: Db, entryId: number) => Promise<number>, name: string, more: boolean) =>
    during(async () => {
      await addScanned(id, addLine);
      if (!more) return leaveScanner(id);
      setNote(`Ajouté : ${name}`);
      setOpen(undefined);
    });

  const panel = open && (
    <Panel key={open.kind} title={open.kind === 'typing' ? 'Taper le code' : 'Produit'} onClose={() => setOpen(undefined)}>
      {open.kind === 'typing' ? (
        <TypeCode onCode={(code) => show({ kind: 'code', code })} />
      ) : (
        <Result
          code={open.code}
          layerId={id}
          replacing={replaceLineId !== undefined}
          saving={saving}
          onAdd={(addLine, name, more) => void add(addLine, name, more)}
          onReplace={(foodId) => void during(() => replaceWith(id, foodId))}
        />
      )}
    </Panel>
  );

  return (
    <Screen title="Code-barres" footer={panel}>
      <div className={styles.screen} {...hide(!!open)}>
        {camera === 'denied' && (
          <Card>
            <EmptyState text="Pas d'accès à la caméra." />
          </Card>
        )}
        <div className={styles.camera} hidden={camera === 'denied'}>
          <video ref={video} playsInline muted aria-hidden="true" />
          <canvas ref={still} hidden={camera === 'live'} aria-hidden="true" />
          <div className={styles.frame} />
        </div>
        <p className={styles.hint} role="status">
          {note || (camera === 'denied' ? '' : 'Place le code dans le cadre.')}
        </p>
        <div className={styles.actions}>
          <Button
            wide
            icon="camera"
            onPress={() => {
              setPicking(true); // la caméra se libère pour l'appareil photo d'iOS
              setNote('');
              file.current!.click();
            }}
          >
            Prendre le code en photo
          </Button>
          <Button wide icon="barcode" onPress={() => show({ kind: 'typing' })}>
            Taper le code
          </Button>
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          aria-label="Photo du code"
          onChange={({ target }) => {
            const [photo] = target.files!;
            void readPhoto(photo);
            target.value = ''; // la même photo peut se reprendre
          }}
        />
      </div>
    </Screen>
  );
}
