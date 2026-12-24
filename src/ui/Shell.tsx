import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { forgetDrafts } from './drafts.ts';
import { dismissError, showError, useError } from './errors.ts';
import { Button } from './kit/Button.tsx';
import { EmptyState } from './kit/EmptyState.tsx';
import { ErrorPanel } from './kit/ErrorPanel.tsx';
import { hide } from './kit/hide.ts';
import { Toaster } from './kit/Toaster.tsx';
import { LayerContext, nextShown, type LayerInfo, type Shown } from './layer.ts';
import { back, useNav, type Layer } from './nav.ts';
import { TabBar, type TabItem } from './TabBar.tsx';
import { UpdateBanner } from './update.tsx';
import { followKeyboard } from './viewport.ts';
import styles from './Shell.module.css';

interface ShellProps {
  tabs: readonly TabItem[];
  /** L'onglet affiché. */
  page: ReactNode;
  /** Le contenu d'un écran poussé ou d'une feuille. */
  render: (layer: Layer) => ReactNode;
}

/** La coque : l'onglet, puis la pile d'écrans et de feuilles, puis l'annonce et le panneau d'erreur. */
export function Shell({ tabs, page, render }: ShellProps) {
  const app = useRef<HTMLDivElement>(null);
  const { tab, layers, instant } = useNav();
  const error = useError((state) => state.text);
  const [stack, setStack] = useState(() => ({
    layers,
    shown: layers.map((layer): Shown => ({ layer, leaving: false, quiet: true })),
  }));
  if (stack.layers !== layers) setStack({ layers, shown: nextShown(stack.shown, layers, instant) });

  useEffect(() => followKeyboard(app.current!), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (useError.getState().text) dismissError();
      else if (useNav.getState().layers.length) back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const gone = (id: number) =>
    setStack((old) => ({ ...old, shown: old.shown.filter(({ layer }) => layer.id !== id) }));

  return (
    <div className={styles.app} ref={app}>
      <div className={styles.fill} {...hide(!!error)}>
        <div className={styles.fill} {...hide(layers.length > 0)} data-base>
          <Catch key={tab}>{page}</Catch>
          <UpdateBanner />
          <TabBar tabs={tabs} />
        </div>
        {stack.shown.map((item) => (
          <ShownLayer key={item.layer.id} {...item} top={item.layer.id === layers.at(-1)?.id} onGone={gone}>
            {render(item.layer)}
          </ShownLayer>
        ))}
      </div>
      <Toaster />
      {error && <ErrorPanel text={error} />}
    </div>
  );
}

interface ShownLayerProps extends Shown {
  top: boolean;
  onGone: (id: number) => void;
  children: ReactNode;
}

function ShownLayer({ layer: { id }, top, leaving, quiet, onGone, children }: ShownLayerProps) {
  const info = useMemo<LayerInfo>(
    () => ({ id, top, leaving, quiet, gone: () => onGone(id) }),
    // onGone ne fait qu'un setState : sa première version suffit.
    [id, top, leaving, quiet],
  );
  /** Il se retire, avec ce qui le couvre : resté là, vide, il bloquerait l'écran du dessous. */
  const crashed = () => {
    forgetDrafts();
    onGone(id);
    while (useNav.getState().layers.some((layer) => layer.id === id)) back();
  };
  return (
    <LayerContext value={info}>
      <Catch onCrash={crashed}>{children}</Catch>
    </LayerContext>
  );
}

/** Un écran qui plante laisse les autres en vie. Un onglet, lui, reste à sa place et propose de recommencer. */
class Catch extends Component<{ onCrash?: () => void; children: ReactNode }> {
  override state = { crashed: false };
  static getDerivedStateFromError() {
    return { crashed: true };
  }
  override componentDidCatch(error: unknown) {
    showError(error);
    this.props.onCrash?.();
  }
  override render() {
    if (!this.state.crashed) return this.props.children;
    if (this.props.onCrash) return null;
    return (
      <main className={styles.crashed}>
        <EmptyState text="Cet écran n'a pas pu s'afficher.">
          <Button onPress={() => this.setState({ crashed: false })}>Réessayer</Button>
        </EmptyState>
      </main>
    );
  }
}
