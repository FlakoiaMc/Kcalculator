import { useEffect, useRef } from 'react';
import { backupStatus, summary } from '../../db/backup.ts';
import { readState } from '../../db/state.ts';
import { exportBackup, forgetBackup, LAST_EXPORT, openBackup, shareAgain, useBackup } from '../backup.ts';
import { Button, Card, Section } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import styles from './BackupSection.module.css';

/** Sauvegarde (D6, D7), une section de Réglages. */
export function BackupSection() {
  const picker = useRef<HTMLInputElement>(null);
  const today = useNav((state) => state.today);
  const { busy, refusal, unshared } = useBackup();
  const facts = useLive(async (db) => ({ last: await readState<string>(db, LAST_EXPORT), ...(await summary(db)) }), []);
  useEffect(() => forgetBackup, []);

  const status = facts && backupStatus(facts.last, facts.from, today);
  const pick = () => picker.current!.click();
  return (
    <Section title="Sauvegarde">
      <Card>
        <div className={styles.body}>
          <p>{status?.text ?? '\u00a0'}</p>
          {unshared ? (
            <Button tone="primary" icon="share" wide disabled={busy} onPress={() => void shareAgain()}>
              Partager le fichier
            </Button>
          ) : (
            <div className={styles.actions}>
              <Button tone={status?.due ? 'primary' : 'secondary'} icon="share" disabled={busy} onPress={() => void exportBackup()}>
                Exporter
              </Button>
              {!refusal && (
                <Button icon="import" disabled={busy} onPress={pick}>
                  Importer
                </Button>
              )}
            </div>
          )}
          <div role="status">{refusal && <p>{refusal}</p>}</div>
          {refusal && (
            <Button icon="import" wide disabled={busy} onPress={pick}>
              Choisir un autre fichier
            </Button>
          )}
          {/* Sans `accept` : iOS griserait un .db. */}
          <input
            ref={picker}
            type="file"
            hidden
            aria-label="Fichier de sauvegarde"
            onChange={({ target }) => {
              const [file] = target.files!;
              target.value = ''; // le même fichier peut se choisir deux fois
              if (file) void openBackup(file);
            }}
          />
        </div>
      </Card>
    </Section>
  );
}
