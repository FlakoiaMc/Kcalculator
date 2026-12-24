import { Icon, type IconName } from './kit/Icon.tsx';
import { goTab, useNav, type Tab } from './nav.ts';
import styles from './TabBar.module.css';

export interface TabItem {
  tab: Tab;
  label: string;
  icon: IconName;
}

/** Les onglets, à gauche du bouton +. À un seul onglet, il n'y a rien à choisir : rien ne s'affiche. */
export function TabBar({ tabs }: { tabs: readonly TabItem[] }) {
  const current = useNav((state) => state.tab);
  if (tabs.length < 2) return null;
  return (
    <nav className={styles.bar} aria-label="Onglets">
      {tabs.map(({ tab, label, icon }) => (
        <button
          key={tab}
          type="button"
          className={styles.tab}
          aria-current={tab === current ? 'page' : undefined}
          onClick={() => goTab(tab)}
        >
          <Icon name={icon} size={24} />
          {label}
        </button>
      ))}
    </nav>
  );
}
