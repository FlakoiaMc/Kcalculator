import { Icon, List, Page, Row } from '../kit/index.ts';
import { push } from '../nav.ts';
import { AiSection } from '../settings/AiSection.tsx';
import { BackupSection } from '../settings/BackupSection.tsx';
import { PackSection } from '../settings/PackSection.tsx';
import { RolloverSection } from '../settings/RolloverSection.tsx';
import { StorageSection } from '../settings/StorageSection.tsx';
import { TargetsSection } from '../settings/TargetsSection.tsx';
import { VersionSection } from '../settings/VersionSection.tsx';

/** Réglages (partie 6). */
export function Settings() {
  return (
    <Page title="Réglages">
      <TargetsSection />
      <RolloverSection />
      <BackupSection />
      <StorageSection />
      <AiSection />
      <PackSection />
      <List>
        <Row title="Sources" leading={<Icon name="label" />} onPress={() => push({ name: 'sources' })} />
      </List>
      <VersionSection />
    </Page>
  );
}
