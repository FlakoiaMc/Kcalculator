import { useLayoutEffect, useRef, useState } from 'react';
import { isNameTaken, renameSetup } from '../../db/setups.ts';
import { Button, TextField } from '../kit/index.ts';
import { write } from '../live.ts';
import styles from './Setups.module.css';

interface RenameProps {
  id: number;
  name: string;
  onChange: (name: string) => void;
  onDone: () => void;
}

/** Le nom d'un setup, à la place de sa rangée (C7). */
export function Rename({ id, name, onChange, onDone }: RenameProps) {
  const actions = useRef<HTMLLIElement>(null);
  const [taken, setTaken] = useState(false);
  const [saving, setSaving] = useState(false);

  // Le menu qui se ferme rend le focus à son bouton : le champ le prend juste après, encore dans le geste.
  useLayoutEffect(() => {
    queueMicrotask(() => actions.current?.previousElementSibling?.querySelector('input')?.focus());
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const done = await write(async (tx) => {
        if (await isNameTaken(tx, name.trim(), id)) return false;
        await renameSetup(tx, id, name.trim());
        return true;
      });
      if (done) return onDone();
      setTaken(true);
    } catch {
      // write() a déjà montré l'erreur ; la saisie reste
    }
    setSaving(false);
  };

  return (
    <>
      <TextField
        label="Nom"
        value={name}
        maxLength={60}
        onChange={(next) => {
          setTaken(false);
          onChange(next);
        }}
      />
      <li ref={actions} className={styles.rename}>
        <p className={styles.taken} role="status">
          {taken && 'Ce nom est déjà pris.'}
        </p>
        <Button tone="quiet" onPress={onDone}>
          Annuler
        </Button>
        <Button disabled={saving || !name.trim()} onPress={() => void save()}>
          Renommer
        </Button>
      </li>
    </>
  );
}
