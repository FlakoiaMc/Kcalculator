import { Page } from '../kit/index.ts';
import { BackupSection } from '../settings/BackupSection.tsx';

/** Ébauche : Réglages (partie 6, étape 2). */
export function Settings() {
  return (
    <Page title="Réglages">
      <BackupSection />
    </Page>
  );
}
