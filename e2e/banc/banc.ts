/**
 * Banc d'essai de la base. Vite sert cette page en développement ; la construction de l'appli l'ignore.
 * Les essais y pilotent le vrai moteur par page.evaluate.
 */
import { openSchema } from '../../src/db/migrate.ts';
import { applyReference } from '../../src/db/reference.ts';
import { updateReference } from '../../src/db/updateReference.ts';
import { openWeb, type WebDatabase } from '../../src/db/web.ts';
import { probe } from './probe.ts';

const bench = { openWeb, openSchema, applyReference, updateReference, probe };

declare global {
  interface Window {
    bench: typeof bench;
    /** La base ouverte par l'essai en cours. */
    database: WebDatabase;
  }
}

window.bench = bench;
