import { useEffect, useState, type ReactNode } from 'react';
import type { WebDatabase } from '../db/web.ts';
import { startFridge } from '../ai/fridge.ts';
import { startAnalyses } from '../ai/queue.ts';
import { startQueue } from '../off/lookup.ts';
import { setDatabase } from './database.ts';
import { restoreDrafts } from './drafts.ts';
import { showError } from './errors.ts';
import { startSpending } from './spending.ts';
import { startFoods } from './foods.ts';
import { startFocus } from './kit/focus.ts';
import { CalendarSheet, ConfirmSheet, MenuSheet } from './kit/sheets.tsx';
import { connect } from './live.ts';
import { startNav, useNav, type Layer, type Tab } from './nav.ts';
import { startLibrary } from './library.ts';
import { startPack } from './pack.ts';
import { AddSheet } from './screens/AddSheet.tsx';
import { Analysis } from './screens/Analysis.tsx';
import { EntryScreen } from './screens/EntryScreen.tsx';
import { FoodScreen } from './screens/FoodScreen.tsx';
import { Home } from './screens/Home.tsx';
import { ScannerScreen } from './screens/ScannerScreen.tsx';
import { Settings } from './screens/Settings.tsx';
import { SourcesScreen } from './screens/SourcesScreen.tsx';
import { TargetsScreen } from './screens/TargetsScreen.tsx';
import { CorrectionSheet } from './screens/CorrectionSheet.tsx';
import { LabelScreen } from './screens/LabelScreen.tsx';
import { EstimateScreen } from './screens/EstimateScreen.tsx';
import { SetupsScreen } from './screens/SetupsScreen.tsx';
import { CopySheet } from './screens/CopySheet.tsx';
import { DishScreen } from './screens/DishScreen.tsx';
import { FeasibleScreen } from './screens/FeasibleScreen.tsx';
import { FiltersSheet } from './screens/FiltersSheet.tsx';
import { FodmapSheet } from './screens/FodmapSheet.tsx';
import { FridgeScreen } from './screens/FridgeScreen.tsx';
import { LinkScreen } from './screens/LinkScreen.tsx';
import { MarkersScreen } from './screens/MarkersScreen.tsx';
import { MyRecipesScreen } from './screens/MyRecipesScreen.tsx';
import { ResultsScreen } from './screens/ResultsScreen.tsx';
import { StockScreen } from './screens/StockScreen.tsx';
import { PortionSheet } from './screens/PortionSheet.tsx';
import { RecipeScreen } from './screens/RecipeScreen.tsx';
import { Recipes } from './screens/Recipes.tsx';
import { ScoreSheet } from './screens/ScoreSheet.tsx';
import { WeightsScreen } from './screens/WeightsScreen.tsx';
import { WelcomeScreen } from './screens/WelcomeScreen.tsx';
import { Shell } from './Shell.tsx';
import { askPersistence } from './storage.ts';
import { TABS } from './TabBar.tsx';
import { startWelcome } from './welcome/answers.ts';

const PAGES: Record<Tab, ReactNode> = { home: <Home />, recipes: <Recipes />, analysis: <Analysis />, settings: <Settings /> };

function renderLayer(layer: Layer): ReactNode {
  if (layer.kind === 'screen') {
    const { screen } = layer;
    switch (screen.name) {
      case 'entry':
        return <EntryScreen {...screen} />;
      case 'food':
        return <FoodScreen {...screen} />;
      case 'targets':
        return <TargetsScreen {...screen} />;
      case 'setups':
        return <SetupsScreen />;
      case 'weights':
        return <WeightsScreen />;
      case 'welcome':
        return <WelcomeScreen {...screen} />;
      case 'recipe':
        return <RecipeScreen {...screen} />;
      case 'estimate':
        return <EstimateScreen {...screen} />;
      case 'sources':
        return <SourcesScreen />;
      case 'scanner':
        return <ScannerScreen {...screen} />;
      case 'label':
        return <LabelScreen {...screen} />;
      case 'dish': {
        const { ref: dish, name, ...rest } = screen; // « ref » est un mot de React
        return <DishScreen dish={dish} {...rest} />;
      }
      case 'results':
        return <ResultsScreen />;
      case 'mine':
        return <MyRecipesScreen />;
      case 'link':
        return <LinkScreen />;
      case 'fridge':
        return <FridgeScreen />;
      case 'stock':
        return <StockScreen />;
      case 'feasible':
        return <FeasibleScreen />;
      case 'markers':
        return <MarkersScreen {...screen} />;
    }
  }
  const { sheet } = layer;
  switch (sheet.name) {
    case 'add':
      return <AddSheet {...sheet} />;
    case 'menu':
      return <MenuSheet {...sheet} />;
    case 'confirm':
      return <ConfirmSheet {...sheet} />;
    case 'calendar':
      return <CalendarSheet {...sheet} />;
    case 'score':
      return <ScoreSheet {...sheet} />;
    case 'copy':
      return <CopySheet {...sheet} />;
    case 'portion':
      return <PortionSheet {...sheet} />;
    case 'correction':
      return <CorrectionSheet {...sheet} />;
    case 'filters':
      return <FiltersSheet />;
    case 'fodmap': {
      const { ref: dish, name, ...rest } = sheet;
      return <FodmapSheet {...(dish && { dish })} {...rest} />;
    }
  }
}

export function App({ database }: { database: WebDatabase }) {
  const [ready, setReady] = useState(false);
  const tab = useNav((state) => state.tab);

  useEffect(() => {
    let current = true; // en développement, React lance l'appli deux fois : seule la seconde s'affiche
    connect(database.db);
    setDatabase(database);
    const stop = [startNav(window), startFocus(), catchErrors(), () => (current = false)];
    // D4 avant tout affichage : une saisie interrompue se rouvre en place, sans montrer l'accueil d'abord.
    void restoreDrafts(database.db)
      .then(() => startWelcome(database.db, () => current))
      .catch(showError)
      .then(() => current && setReady(true));
    void startFoods(database);
    void askPersistence();
    startQueue();
    startSpending();
    startAnalyses();
    startPack();
    startLibrary();
    startFridge();
    return () => stop.forEach((end) => end());
  }, [database]);

  return ready ? <Shell tabs={TABS} page={PAGES[tab]} render={renderLayer} /> : null;
}

/** Ce que personne n'a rattrapé s'affiche aussi. */
function catchErrors(): () => void {
  const onError = (event: ErrorEvent) => showError(event.error ?? event.message);
  const onRejection = (event: PromiseRejectionEvent) => showError(event.reason);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
