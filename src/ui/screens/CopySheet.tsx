import { useState } from 'react';
import { plural } from '../../core/format.ts';
import { entryView } from '../../db/journal.ts';
import styles from '../copy/Copy.module.css';
import { copyInto } from '../journal.ts';
import { Button, Calendar, Sheet } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { closeSheet, useNav } from '../nav.ts';

/** « Copier vers… », un ou plusieurs jours (J22). `title` : ce qui se copie. */
export function CopySheet({ entryIds, title }: { entryIds: readonly number[]; title: string }) {
  const today = useNav((state) => state.today);
  const [days, setDays] = useState<readonly string[]>([]);
  const [saving, setSaving] = useState(false);
  // Une entrée en attente ne se copie pas : elle ne compte pas (I16).
  const n = useLive(
    async (db) => (await Promise.all(entryIds.map((id) => entryView(db, id)))).filter((view) => view?.lines.length).length,
    [entryIds.join()],
  );

  const toggle = (day: string) => setDays(days.includes(day) ? days.filter((other) => other !== day) : [...days, day]);
  const copy = async () => {
    setSaving(true);
    try {
      await copyInto(entryIds, days);
      closeSheet();
    } catch {
      setSaving(false); // write() a déjà montré l'erreur ; les jours choisis restent
    }
  };

  const chosen = `${n} ${plural(n ?? 0, 'entrée')} sur ${days.length} ${plural(days.length, 'jour')}`;
  return (
    <Sheet
      title="Copier vers"
      footer={
        <>
          <span role="status" className={styles.quiet}>
            {n !== undefined && (days.length ? chosen : 'Choisis un ou plusieurs jours.')}
          </span>
          <Button tone="primary" disabled={saving || !days.length || !n} onPress={() => void copy()}>
            Copier
          </Button>
        </>
      }
    >
      <p className={styles.quiet}>{title}</p>
      <Calendar selected={days} today={today} onPick={toggle} />
    </Sheet>
  );
}
