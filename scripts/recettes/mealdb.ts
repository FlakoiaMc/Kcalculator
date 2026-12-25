/**
 * La bibliothèque de TheMealDB sur le PC, pour remplir et contrôler les tables (R9). Elle reste dans .cache/ : rien n'autorise à
 * republier ses textes ni ses photos.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];
const PAUSE = 1000;

const fileOf = (folder: string, letter: string) => join(folder, `${letter}.json`);

/** Une lettre à la fois, une seule fois : ce qui est déjà là ne se redemande pas. */
export async function download(folder: string): Promise<void> {
  mkdirSync(folder, { recursive: true });
  for (const letter of LETTERS) {
    const file = fileOf(folder, letter);
    if (existsSync(file)) continue;
    const answer = await fetch(`https://www.themealdb.com/api/json/v1/1/search.php?f=${letter}`);
    if (!answer.ok) throw new Error(`TheMealDB répond ${answer.status} à la lettre ${letter} : relance, le reste est gardé`);
    const text = await answer.text();
    // Une page d'erreur ne passe pas pour une lettre ; un téléchargement coupé non plus.
    if (!('meals' in JSON.parse(text))) throw new Error(`lettre ${letter} : ce n'est pas une réponse de TheMealDB`);
    writeFileSync(`${file}.part`, text);
    renameSync(`${file}.part`, file);
    console.log(`lettre ${letter}, ${Math.round(text.length / 1024)} Ko`);
    await pause(PAUSE);
  }
}

/** Les 26 réponses, telles que reçues. */
export const readLetters = (folder: string): unknown[] =>
  LETTERS.map((letter) => JSON.parse(readFileSync(fileOf(folder, letter), 'utf8')));
