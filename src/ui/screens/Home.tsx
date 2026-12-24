import { dayTitle } from '../../core/day.ts';
import { EmptyState, FloatingButton, Page } from '../kit/index.ts';
import { openSheet, setDay, useNav } from '../nav.ts';

/** Ébauche : l'accueil (partie 6). */
export function Home() {
  const { day, today } = useNav();
  return (
    <Page
      title={dayTitle(day, today)}
      onTitle={() => openSheet({ name: 'calendar', day, pick: setDay })}
      floating={<FloatingButton label="Ajouter" onPress={() => openSheet({ name: 'add' })} />}
    >
      <EmptyState text="Rien noté." />
    </Page>
  );
}
