import { AddButton } from '../AddButton.tsx';
import { List, Page, Row, Section } from '../kit/index.ts';
import { push } from '../nav.ts';
import { AiSection } from '../settings/AiSection.tsx';
import { BackupSection } from '../settings/BackupSection.tsx';
import { PackRow } from '../settings/PackSection.tsx';
import { RolloverSection } from '../settings/RolloverSection.tsx';
import { SpendingCard } from '../settings/SpendingCard.tsx';
import { StorageSection } from '../settings/StorageSection.tsx';
import { PlanSection, TargetsSection } from '../settings/TargetsSection.tsx';
import { VersionRow } from '../settings/VersionSection.tsx';

/** Réglages (partie 6). */
export function Settings() {
  return (
    <Page title="Réglages" floating={<AddButton />}>
      <TargetsSection />
      <PlanSection />
      <RolloverSection />
      <BackupSection />
      <StorageSection />
      <AiSection>
        <SpendingCard />
      </AiSection>
      <Section title="À propos">
        <List>
          <PackRow />
          <Row title="Sources" icon="label" onPress={() => push({ name: 'sources' })} />
          <VersionRow />
        </List>
      </Section>
    </Page>
  );
}
