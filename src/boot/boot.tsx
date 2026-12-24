import { Component, StrictMode, type ComponentType, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { openSchema } from '../db/migrate.ts';
import { AlreadyOpenError, openWeb, type WebDatabase } from '../db/web.ts';
import { errorText, showError, useError } from '../ui/errors.ts';
import '../ui/theme.css';
import { AlreadyOpen, Failure } from './screens.tsx';

/** Au-delà, en ms, un écran vide ne suffit plus : on dit que la base ne répond pas. */
const TOO_LONG = 10_000;

/** Ouvre la base, puis affiche l'appli, ou l'écran qui dit pourquoi elle ne s'ouvre pas. */
export async function boot(App: ComponentType<{ database: WebDatabase }>): Promise<void> {
  const root = createRoot(document.getElementById('root')!);
  const fail = (error: unknown) =>
    root.render(error instanceof AlreadyOpenError ? <AlreadyOpen /> : <Failure text={errorText(error, 'Démarrage')} />);

  const slow = setTimeout(() => fail(new Error('La base ne répond pas.')), TOO_LONG);
  try {
    const database = await openWeb({ onLost: () => location.reload() });
    await openSchema(database.db);
    root.render(
      <StrictMode>
        <Guard>
          <App database={database} />
        </Guard>
      </StrictMode>,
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
