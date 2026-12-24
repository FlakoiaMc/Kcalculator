import { createRoot } from 'react-dom/client';
import { Icon, type IconName } from '../ui/kit/Icon.tsx';
import '../ui/theme.css';
import styles from './install.module.css';
import screens from './screens.module.css';

/** iPhone, hors de l'icône de l'écran d'accueil : ce qui s'y noterait resterait dans le navigateur (D10). */
export function mustInstall(page: Window): boolean {
  const { userAgent, standalone } = page.navigator as Navigator & { standalone?: boolean };
  if (!/iPhone|iPod/.test(userAgent)) return false;
  return !standalone && !page.matchMedia('(display-mode: standalone)').matches;
}

/** Safari ne signe que de ces trois mots ; les autres navigateurs d'iOS y glissent le leur (CriOS, FxiOS, EdgiOS…). */
const isSafari = (userAgent: string) => /Version\/[\d.]+ Mobile\/\w+ Safari\/[\d.]+$/.test(userAgent);

const STEPS: readonly { icon: IconName; text: string; help: string }[] = [
  {
    icon: 'share',
    text: 'Touche « Partager ».',
    help: "Depuis iOS 26, il est derrière « ••• », à côté de l'adresse.",
  },
  {
    icon: 'install',
    text: "Choisis « Sur l'écran d'accueil ».",
    help: "S'il ne se voit pas, fais défiler la feuille.",
  },
  {
    icon: 'plus',
    text: 'Touche « Ajouter ».',
    help: 'Laisse « Ouvrir comme app web » activé.',
  },
];

/** À la place de toute l'appli : ni base, ni service worker. */
export function showInstall(): void {
  createRoot(document.getElementById('root')!).render(isSafari(navigator.userAgent) ? <Install /> : <OpenSafari />);
}

function Install() {
  return (
    <main className={screens.page}>
      <h1>Installe KCalculator</h1>
      <p>Elle s'ouvre depuis l'écran d'accueil, et c'est là qu'elle garde tes repas.</p>
      <ol className={styles.steps}>
        {STEPS.map(({ icon, text, help }, index) => (
          <li key={icon} className={styles.step}>
            <span className={styles.drawing}>
              <Icon name={icon} size={28} />
            </span>
            <div>
              <h2>
                {index + 1}. {text}
              </h2>
              <p>{help}</p>
            </div>
          </li>
        ))}
      </ol>
      <p>Ouvre-la ensuite par son icône, avec du réseau la première fois.</p>
    </main>
  );
}

function OpenSafari() {
  return (
    <main className={screens.page}>
      <h1>Ouvre cette page dans Safari.</h1>
      <p>KCalculator s'installe depuis Safari. Voici son adresse :</p>
      <p className={screens.report}>{location.href}</p>
    </main>
  );
}
