import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { restoreDrafts } from '../drafts.ts';
import { startFocus } from '../kit/focus.ts';
import { CalendarSheet, ConfirmSheet, MenuSheet } from '../kit/sheets.tsx';
import { connect } from '../live.ts';
import { startNav, useNav, type Layer, type Tab } from '../nav.ts';
import { Shell } from '../Shell.tsx';
import type { TabItem } from '../TabBar.tsx';
import '../theme.css';
import { demoDb } from './demo.ts';
import { DemoAdd } from './DemoAdd.tsx';
import { DemoEntry } from './DemoEntry.tsx';
import { DemoFood, DemoTargets } from './DemoForms.tsx';
import { DemoHome } from './DemoHome.tsx';
import { Crash, DemoKit } from './DemoKit.tsx';

/**
 * Tout le kit, en développement seulement : `npm run dev`, puis /Kcalculator/src/ui/gallery/.
 * Aucune base : des données inventées, en mémoire ; les brouillons, dans sessionStorage.
 * `?tab=analysis` : les composants un par un ; `?text=200` : texte à 200 % ; `?tabs=1` : sans barre d'onglets.
 */
const params = new URLSearchParams(location.search);
document.documentElement.style.fontSize = params.has('text') ? `${(17 * Number(params.get('text'))) / 100}px` : '';

const TABS: readonly TabItem[] = [
  { tab: 'home', label: 'Accueil', icon: 'home' },
  { tab: 'analysis', label: 'Kit', icon: 'progress' },
  { tab: 'settings', label: 'Réglages', icon: 'settings' },
];
const PAGES: Record<Tab, ReactNode> = { home: <DemoHome />, recipes: null, analysis: <DemoKit />, settings: <DemoKit icons /> };

function renderLayer(layer: Layer): ReactNode {
  if (layer.kind === 'screen') {
    const { screen } = layer;
    if (screen.name === 'entry') return screen.entryId ? <DemoEntry /> : <Crash />;
    return screen.name === 'food' ? <DemoFood seedName={screen.seedName} /> : <DemoTargets />;
  }
  const { sheet } = layer;
  if (sheet.name === 'add') return <DemoAdd />;
  if (sheet.name === 'menu') return <MenuSheet {...sheet} />;
  if (sheet.name === 'confirm') return <ConfirmSheet {...sheet} />;
  return sheet.name === 'calendar' ? <CalendarSheet {...sheet} /> : null;
}

function Gallery() {
  const tab = useNav((state) => state.tab);
  return <Shell tabs={TABS.slice(0, Number(params.get('tabs') ?? 3))} page={PAGES[tab]} render={renderLayer} />;
}

connect(demoDb);
startNav(window);
startFocus();
await restoreDrafts(demoDb);
useNav.setState({ tab: (params.get('tab') as Tab | null) ?? 'home' });
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Gallery />
  </StrictMode>,
);
