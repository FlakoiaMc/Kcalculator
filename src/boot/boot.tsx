import { Component, StrictMode, type ComponentType, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { isBlank, openSchema } from '../db/migrate.ts';
import { AlreadyOpenError, openWeb, type WebDatabase } from '../db/web.ts';
import { importIntoEmpty } from '../ui/backup.ts';
import { errorText, showError, useError } from '../ui/errors.ts';
import '../ui/theme.css';
import { AlreadyOpen, Failure, Lost } from './screens.tsx';

/** Au-delà, en ms, un écran vide ne suffit plus : on dit que la base ne répond pas. */
const TOO_LONG = 10_000;

/**
 * Une base a eu son schéma ici. 'kcal.storage' ne le dit pas : il s'écrit dès l'ouverture, et une appli tuée à son tout
 * premier lancement passerait pour une base disparue.
 */
const FILLED = 'kcal.base';

/** Ouvre la base, puis affiche l'appli, ou l'écran qui dit pourquoi elle ne s'ouvre pas. */
export async function boot(App: ComponentType<{ database: WebDatabase }>): Promise<void> {
  const root = createRoot(document.getElementById('root')!);
  const fail = (error: unknown) =>
    root.render(error instanceof AlreadyOpenError ? <AlreadyOpen /> : <Failure text={errorText(error, 'Démarrage')} />);

  const slow = setTimeout(() => fail(new Error('La base ne répond pas.')), TOO_LONG);
  try {
    const database = await openWeb({ onLost: () => location.reload() });
    const show = async () => {
      await openSchema(database.db);
      localStorage.setItem(FILLED, '1');
      root.render(
        <StrictMode>
          <Guard>
            <App database={database} />
          </Guard>
        </StrictMode>,
      );
    };
    if (!localStorage.getItem(FILLED) || !(await isBlank(database.db))) return await show();
    const load = async (file: File) => {
      const refusal = await importIntoEmpty(database, file);
      if (!refusal) await show();
      return refusal;
    };
    root.render(
      <Lost
        onFresh={() => void show().catch(fail)}
        onImport={(file) => load(file).catch((error: unknown) => (fail(error), undefined))}
      />,
    );
  } catch (error) {
    fail(error);
  } finally {
    clearTimeout(slow);
  }
}

/** Dernier filet : une erreur d'affichage que l'appli n'a pas contenue laisse le texte à copier, pas un écran vide. */
class Guard extends Component<{ children: ReactNode }, { text?: string }> {
  override state: { text?: string } = {};

  static getDerivedStateFromError() {
    return { text: '' };
  }

  override componentDidCatch(error: unknown) {
    showError(error); // il connaît l'écran affiché
    this.setState({ text: useError.getState().text ?? '' });
  }

  override render() {
    const { text } = this.state;
    return text === undefined ? this.props.children : <Failure text={text} />;
  }
}
