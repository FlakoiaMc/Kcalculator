import { useState } from 'react';
import { hasValidKey, normalizeBarcode } from '../../core/barcode.ts';
import { Button } from '../kit/index.ts';
import styles from './Scan.module.css';

/** « Taper le code » : la clé de contrôle se vérifie avant tout appel. */
export function TypeCode({ onCode }: { onCode: (code: string) => void }) {
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);
  const submit = () => {
    const code = normalizeBarcode(text.replace(/\s/g, ''));
    if (code && hasValidKey(code)) onCode(code);
    else setWrong(true);
  };
  return (
    <>
      <h2 className={styles.title}>Taper le code</h2>
      <input
        className={styles.code}
        aria-label="Code-barres"
        inputMode="numeric"
        autoComplete="off"
        maxLength={20}
        data-autofocus
        value={text}
        onChange={({ target }) => {
          setText(target.value);
          setWrong(false);
        }}
        onKeyDown={({ key }) => key === 'Enter' && submit()}
      />
      <p role="status" className={styles.quiet} hidden={!wrong}>
        {wrong && "Ce code n'est pas complet ou contient une erreur."}
      </p>
      <Button tone="primary" wide disabled={!text.trim()} onPress={submit}>
        Chercher
      </Button>
    </>
  );
}
