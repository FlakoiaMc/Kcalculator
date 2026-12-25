import { useState } from 'react';
import { flushSync } from 'react-dom';
import { AddButton } from '../AddButton.tsx';
import { PlateView } from '../analysis/PlateView.tsx';
import type { Span } from '../../core/progress.ts';
import { weighings } from '../../db/progress.ts';
import { IconButton, Page, Segments } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import { BodyView } from '../progress/BodyView.tsx';
import { WeighForm } from '../progress/WeighForm.tsx';
import styles from '../analysis/Analysis.module.css';

type View = 'plate' | 'body';
const VIEWS = [
  { value: 'plate', label: 'Assiette' },
  { value: 'body', label: 'Corps' },
] as const;

/** L'onglet Analyse (S16) : « Assiette », ce qui a été mangé ; « Corps », le poids. « Peser » est en tête des deux (S1). */
export function Analysis() {
  const [view, setView] = useState<View>('plate');
  const [span, setSpan] = useState<Span>(7);
  const today = useNav((state) => state.today);
  const [weighing, setWeighing] = useState(false);
  const weights = useLive(weighings, []); // lues d'avance : « Peser » ouvre le clavier dans le geste, sinon iOS refuse
  return (
    <Page
      title="Analyse"
      floating={<AddButton />}
      action={
        <div className={styles.tools}>
          <IconButton label="Peser" icon="scale" tone="top" onPress={() => flushSync(() => setWeighing(true))} />
          <Segments label="Vue" options={VIEWS} value={view} onChange={setView} />
        </div>
      }
    >
      {weighing && weights && <WeighForm label="Peser" day={today} kg={weights.at(-1)?.kg ?? null} onDone={() => setWeighing(false)} />}
      {view === 'plate' ? <PlateView span={span} onSpan={setSpan} /> : <BodyView />}
    </Page>
  );
}
