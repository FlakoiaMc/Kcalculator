/** Le vrai démarrage (src/boot), avec une appli factice qui sait planter. */
import { useState } from 'react';
import { boot } from '../../src/boot/boot.tsx';
import type { WebDatabase } from '../../src/db/web.ts';

function App({ database }: { database: WebDatabase }) {
  const [crash, setCrash] = useState(false);
  window.database = database;
  if (crash) throw new Error('plantage à l’affichage');
  return (
    <>
      <h1>Appli affichée</h1>
      <button onClick={() => setCrash(true)}>Planter</button>
    </>
  );
}

void boot(App);
