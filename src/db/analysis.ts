import type { AiAnalysis, AiLine } from '../core/ai.ts';
import { readAnalysis } from '../ai/answers.ts';
import { CONTRACT_VERSION } from '../ai/contract.ts';
import { tidyLines } from '../core/check.ts';
import { sameFood, type Change } from '../core/diff.ts';
import { candidates, nameKey, sure, toQuantity } from '../core/match.ts';
import { prepare } from '../core/search.ts';
import { NUTRIENTS, type LineOrigin } from '../core/types.ts';
import type { Db, SqlValue } from './db.ts';
import { foodById, foodItems, recentFoodIds } from './foods.ts';
import { absorbPortions, createEntry, nextPosition, removeEntries } from './journal.ts';
import { FRIDGE_SCAN } from './stock.ts';

/** Un appel plus vieux a été coupé avec l'appli (I12). */
export const STALE = 120_000;

/** La dernière analyse d'une entrée, telle que l'écran la montre. */
export interface AnalysisView {
  id: number;
  kind: 'photo' | 'text' | 'correction';
  state: 'waiting' | 'running' | 'answered' | 'done' | 'failed' | 'cancelled';
  /** Le texte ou la note envoyés. */
  text: string;
  attempts: number;
  /** Phrase à montrer si elle a échoué, ou ce qui la fait attendre. */
  error: string | null;
  /** Une photo en est à sa seconde lecture (I18). */
  checking: boolean;
  /** La seconde lecture est faite : c'est elle qui a rempli l'entrée. */
  checked: boolean;
  answer: AiAnalysis | null;
}

/** Une analyse à envoyer, ou à finir. */
export interface Job {
  id: number;
  entry_id: number;
  kind: AnalysisView['kind'];
  input_text: string;
  attempts: number;
  response: string | null;
  photo_file: string | null;
  /** 1 : plus de seconde lecture à faire, `response` l'est déjà ou elle n'a rien donné (I18). */
  checked: 0 | 1;
}

const LAST = '(SELECT MAX(id) FROM analysis WHERE entry_id = ?1)';
const NO_LINE = 'NOT EXISTS (SELECT 1 FROM entry_line WHERE entry_id = analysis.entry_id)';
const JOB = 'a.id, a.entry_id, a.kind, a.input_text, a.attempts, a.response, (a.checked OR a.started_at IS NULL) AS checked, e.photo_file FROM analysis a JOIN entry e ON e.id = a.entry_id';

// ------------------------------------------------------------- Demander

/** L'entrée et son analyse, écrites ensemble (I4, I5). Rend l'entrée. */
export const requestAnalysis = (
  db: Db,
  { day, time, name, text = '', photo }: { day: string; time: string; name: string; text?: string; photo?: string },
): Promise<number> =>
  db.tx(async (tx) => {
    const entryId = await createEntry(tx, { day, time, name, photo_file: photo ?? null });
    await tx.run('INSERT INTO analysis (entry_id, kind, input_text) VALUES (?, ?, ?)', [entryId, photo ? 'photo' : 'text', text]);
    return entryId;
  });

/** Une phrase qui corrige une entrée déjà remplie (I14). Elle remplace celle qui attendait encore. */
export const requestCorrection = (db: Db, entryId: number, text: string): Promise<void> =>
  db.tx(async (tx) => {
    await tx.run("UPDATE analysis SET state = 'cancelled' WHERE entry_id = ? AND state IN ('waiting', 'running', 'answered')", [entryId]);
    await tx.run("INSERT INTO analysis (entry_id, kind, input_text) VALUES (?, 'correction', ?)", [entryId, text]);
  });

/** « Reprendre ». Une réponse déjà là ne se redemande pas (I13). Sans effet sur une entrée remplie à la main entre-temps (I12). */
export async function retryAnalysis(db: Db, entryId: number): Promise<void> {
  await db.run(
    `UPDATE analysis SET state = IIF(state = 'cancelled' AND kind <> 'correction' AND response IS NOT NULL, 'answered', 'waiting'), attempts = 0, next_try_at = NULL, error = NULL
     WHERE id = ${LAST} AND state IN ('waiting', 'failed', 'cancelled') AND (kind = 'correction' OR ${NO_LINE})`,
    [entryId],
  );
}

/** « Saisir à la main », ou une correction abandonnée. */
export async function cancelAnalysis(db: Db, entryId: number): Promise<void> {
  await db.run(
    `UPDATE analysis SET state = 'cancelled' WHERE id = ${LAST} AND state IN ('waiting', 'running', 'answered', 'failed')`,
    [entryId],
  );
}

export async function analysisOf(db: Db, entryId: number): Promise<AnalysisView | null> {
  const row = await db.get<Omit<AnalysisView, 'answer' | 'checking' | 'checked'> & { response: string | null; checked: 0 | 1; alone: 0 | 1 }>(
    `SELECT id, kind, state, input_text AS text, attempts, error, response, checked, started_at IS NULL AS alone FROM analysis WHERE id = ${LAST}`,
    [entryId],
  );
  if (!row) return null;
  const { response, checked, alone, ...rest } = row;
  const reading = rest.state === 'running' || rest.state === 'answered';
  const checking = reading && response !== null && (rest.state === 'running' || rest.error !== null || checked === 1 || alone === 1);
  const view = { ...rest, checking, checked: checked === 1 };
  const settled = view.state === 'answered' || view.state === 'done';
  return { ...view, answer: settled ? answerIn(response) : null };
}

/** Une réponse que le contrôle refuse n'a rien à montrer : la file la déclare ratée. */
function answerIn(response: string | null): AiAnalysis | null {
  try {
    return response === null ? null : readAnalysis(JSON.parse(response));
  } catch {
    return null;
  }
}

/** « C'est bon » (I9). */
export async function approve(db: Db, entryId: number): Promise<void> {
  await db.run('UPDATE entry SET needs_review = 0 WHERE id = ?', [entryId]);
}

// ------------------------------------------------------- La file (I12)

/** Coupée en plein appel, une analyse repart. À n'appeler que si aucun appel n'est en cours. */
export async function recoverAnalyses(db: Db, now: string): Promise<void> {
  const stale = new Date(Date.parse(now) - STALE).toISOString();
  await db.run("UPDATE analysis SET state = 'waiting' WHERE state = 'running' AND response IS NULL AND (started_at IS NULL OR started_at < ?)", [stale]);
  // Coupée pendant sa seconde lecture, une photo garde la première : elle est déjà payée (I18).
  await db.run("UPDATE analysis SET state = 'answered' WHERE state = 'running' AND response IS NOT NULL");
}

/** La plus ancienne demande prête à partir, marquée « running ». Une entrée déjà remplie n'attend plus rien. */
export const claimAnalysis = (db: Db, now: string): Promise<Job | null> =>
  db.tx(async (tx) => {
    await tx.run(`UPDATE analysis SET state = 'cancelled' WHERE state IN ('waiting', 'answered') AND kind <> 'correction' AND NOT ${NO_LINE}`);
    const job = await tx.get<Job>(
      `SELECT ${JOB} WHERE a.state = 'waiting' AND (a.next_try_at IS NULL OR a.next_try_at <= ?) ORDER BY a.id LIMIT 1`,
      [now],
    );
    if (!job) return null;
    await tx.run("UPDATE analysis SET state = 'running', started_at = ?, attempts = attempts + 1, next_try_at = NULL, error = NULL, response = NULL, checked = 0 WHERE id = ?", [now, job.id]);
    return { ...job, attempts: job.attempts + 1, response: null, checked: 0 };
  });

/** Les réponses reçues dont la suite n'est pas faite. */
export const answeredJobs = (db: Db): Promise<Job[]> => db.all<Job>(`SELECT ${JOB} WHERE a.state = 'answered' ORDER BY a.id`);

/** Quand la file aura de nouveau à faire, sans autre signal ; null si rien n'attend une heure. */
export async function nextWake(db: Db): Promise<number | null> {
  const rows = await db.all<{ state: string; next_try_at: string | null; started_at: string | null }>(
    "SELECT state, next_try_at, started_at FROM analysis WHERE state = 'running' OR (state = 'waiting' AND next_try_at IS NOT NULL)",
  );
  const times = rows.map((row) => (row.state === 'running' ? Date.parse(row.started_at!) + STALE + 1 : Date.parse(row.next_try_at!)));
  return times.length ? Math.min(...times) : null;
}

/** Range la réponse brute dès son arrivée (I13) ; `checked` : la seconde lecture remplace la première (I18). Rend faux si l'entrée ou la demande est partie entre-temps. */
export async function receiveAnswer(db: Db, id: number, { json, model }: { json: unknown; model: string }, checked = false): Promise<boolean> {
  const { changes } = await db.run(
    "UPDATE analysis SET state = 'answered', error = NULL, response = ?, model = ?, contract_version = ?, checked = ? WHERE id = ? AND state = 'running'",
    [JSON.stringify(json ?? null), model, CONTRACT_VERSION, Number(checked), id],
  );
  return changes > 0;
}

/** La seconde lecture part : la première reste rangée, « running » dit qu'un appel est en cours (I18). Rend faux si plus rien ne l'attend. */
export async function startCheck(db: Db, id: number, now: string): Promise<boolean> {
  const { changes } = await db.run(
    `UPDATE analysis SET state = 'running', started_at = ?, error = NULL WHERE id = ? AND state = 'answered' AND ${NO_LINE}`,
    [now, id],
  );
  return changes > 0;
}

/** La seconde lecture n'a rien donné : retour à la première. `error` : ce qui la fait attendre, null si on s'en passe ; l'heure de départ s'efface alors, pour qu'une appli tuée ne la repaie pas. */
export async function leaveCheck(db: Db, id: number, error: string | null): Promise<void> {
  await db.run("UPDATE analysis SET state = 'answered', error = ?1, started_at = IIF(?1 IS NULL, NULL, started_at) WHERE id = ?2 AND state = 'running'", [error, id]);
}

/** Remet à plus tard. `counted` : l'appel est parti ; sans réseau, l'essai ne compte pas. */
export async function postponeAnalysis(db: Db, id: number, { error, next, counted }: { error: string; next: string | null; counted: boolean }): Promise<void> {
  await db.run(
    "UPDATE analysis SET state = 'waiting', error = ?, next_try_at = ?, attempts = attempts - ? WHERE id = ? AND state = 'running'",
    [error, next, counted ? 0 : 1, id],
  );
}

export async function failAnalysis(db: Db, id: number, error: string): Promise<void> {
  await db.run("UPDATE analysis SET state = 'failed', error = ? WHERE id = ? AND state IN ('running', 'answered')", [error, id]);
}

/** Les lignes et « done » d'un seul coup. `foodIds` : l'aliment de chaque ligne de la réponse, null si aucun ne convient. Rend faux si plus rien ne l'attend. */
export const fillEntry = (db: Db, id: number, answer: AiAnalysis, foodIds: readonly (number | null)[]): Promise<boolean> =>
  db.tx(async (tx) => {
    const { changes } = await tx.run(`UPDATE analysis SET state = 'done', error = NULL WHERE id = ? AND state = 'answered' AND ${NO_LINE}`, [id]);
    if (!changes) return false;
    const { entry_id, kind } = (await tx.get<{ entry_id: number; kind: Job['kind'] }>('SELECT entry_id, kind FROM analysis WHERE id = ?', [id]))!;
    // Une phrase garde ses lignes comme elles ont été dites ; une photo passe les contrôles d'I18.
    const lines = kind === 'photo' ? tidyLines(answer.lignes, foodIds) : answer.lignes.map((line, rank) => ({ line, rank, foodId: foodIds[rank] ?? null }));
    for (const { rank, line, foodId } of lines) await writeLine(tx, entry_id, rank, line, foodId);
    // Une phrase est déjà le nom de son entrée (I4) ; une photo n'en a pas.
    await tx.run("UPDATE entry SET needs_review = 1, name = IIF(name = '', ?, name) WHERE id = ?", [answer.nom_entree, entry_id]);
    return true;
  });

const ORIGINS: Record<AiLine['origine'], LineOrigin> = { donnee: 'given', vue: 'seen', supposee: 'assumed' };

/** Une ligne née de l'IA, dans ma part (J3). Sa position est son rang dans la réponse : le lien avec ses alternatives (I10). */
async function writeLine(tx: Db, entryId: number, position: number, line: AiLine, foodId: number | null): Promise<void> {
  const found = foodId === null ? null : await foodById(tx, foodId);
  const { quantity: q } = toQuantity(line, found?.food.basis ?? 'g', found?.units ?? []);
  const { portions } = (await tx.get<{ portions: number }>('SELECT portions FROM entry WHERE id = ?', [entryId]))!;
  const row: Record<string, SqlValue> = {
    ...{ entry_id: entryId, position, origin: ORIGINS[line.origine], ...q, quantity: q.quantity / portions },
    ...(found ? { food_id: foodId, name: found.food.name, basis: found.food.basis } : { name: line.nom || 'Aliment' }), // I11
    ...(found && Object.fromEntries(NUTRIENTS.map((n) => [n, found.food[n]]))),
  };
  const columns = Object.keys(row);
  await tx.run(`INSERT INTO entry_line (${columns}) VALUES (${columns.map(() => '?')})`, Object.values(row));
}

// ------------------------------------------------------ Corriger (I14)

/** Applique les différences cochées et clôt la correction. */
export const applyChanges = (db: Db, entryId: number, changes: readonly Change[]): Promise<void> =>
  db.tx(async (tx) => {
    const { changes: closed } = await tx.run(
      `UPDATE analysis SET state = 'done' WHERE id = ${LAST} AND kind = 'correction' AND state = 'answered'`,
      [entryId],
    );
    if (!closed) return;
    const wanted = changes.filter(({ kind, checked }) => checked && kind !== 'kept');
    if (!wanted.length) return;
    const pick = await picker(tx, wanted);
    for (const { line, answer } of wanted) {
      if (line && answer && sameFood(line, answer)) {
        const units = line.food_id === null ? [] : ((await foodById(tx, line.food_id))?.units ?? []);
        const { quantity: q } = toQuantity(answer, line.basis, units);
        // Claude a vu et rendu ma part ; la base garde une portion (J3).
        await tx.run(
          'UPDATE entry_line SET quantity = ? / (SELECT portions FROM entry WHERE id = entry_id), unit_label = ?, unit_amount = ?, origin = ? WHERE id = ?',
          [q.quantity, q.unit_label, q.unit_amount, ORIGINS[answer.origine], line.id],
        );
        continue;
      }
      // Un autre aliment prend une place neuve : les alternatives de l'ancien ne le concernent pas.
      const position = await nextPosition(tx, entryId);
      if (line) await tx.run('DELETE FROM entry_line WHERE id = ?', [line.id]);
      if (answer) await writeLine(tx, entryId, position, answer, await pick(answer));
    }
    const { n } = (await tx.get<{ n: number }>('SELECT COUNT(*) AS n FROM entry_line WHERE entry_id = ?', [entryId]))!;
    if (!n) return removeEntries(tx, [entryId]); // J1
    await absorbPortions(tx, entryId);
    await approve(tx, entryId); // l'utilisateur vient de relire les lignes
  });

/** Ici, pas d'appel : une transaction n'attend pas le réseau. À défaut de certitude, le premier candidat (I7). */
async function picker(tx: Db, changes: readonly Change[]): Promise<(line: AiLine) => Promise<number | null>> {
  if (!changes.some(({ line, answer }) => answer && !(line && sameFood(line, answer)))) return async () => null;
  const foods = (await foodItems(tx)).map((item) => prepare(item));
  const used = new Set(await recentFoodIds(tx, -1));
  return async (line) => {
    const known = await knownChoice(tx, line);
    if (known !== null) return known;
    const hits = candidates(line, foods, used);
    return (sure(line, hits) ?? hits[0]?.item)?.id ?? null;
  };
}

/**
 * Une ligne que l'IA n'a pas su nommer, scannée sans réseau (I11, P8) : elle attend ce produit, à son poids, comme celles
 * d'addPending. Rend faux si elle a déjà des valeurs : un produit à venir ne les remplace pas.
 */
export const waitForProduct = (db: Db, lineId: number, code: string): Promise<boolean> =>
  db.tx(async (tx) => {
    const { changes } = await tx.run(
      `UPDATE entry_line SET barcode = ?1, name = 'Produit ' || ?1, origin = 'user' WHERE id = ?2 AND food_id IS NULL AND kcal IS NULL`,
      [code, lineId],
    );
    if (changes) await tx.run('UPDATE entry SET needs_review = 0 WHERE id = (SELECT entry_id FROM entry_line WHERE id = ?)', [lineId]);
    return changes > 0;
  });

// ------------------------------------------------------- Mémoire (I10)

/** La ligne de la réponse d'où vient celle-ci ; undefined si elle n'en vient pas. */
async function bornFrom(db: Db, lineId: number): Promise<AiLine | undefined> {
  const row = await db.get<{ position: number; response: string }>(
    `SELECT l.position, a.response FROM entry_line l JOIN analysis a ON a.entry_id = l.entry_id
     WHERE l.id = ? AND a.kind <> 'correction' AND a.state = 'done' ORDER BY a.id DESC LIMIT 1`,
    [lineId],
  );
  return row && answerIn(row.response)?.lignes[row.position];
}

/** Ce que l'IA proposait d'autre pour cette ligne. Vide si elle ne vient pas de l'IA. */
export async function alternativesOf(db: Db, lineId: number): Promise<string[]> {
  return (await bornFrom(db, lineId))?.alternatives ?? [];
}

const matchKey = ({ nom, etat, marque }: AiLine) => [nameKey(nom), etat, nameKey(marque)];

/** Retient l'aliment choisi à la place de celui de l'IA. Sans effet sur une autre ligne. */
export async function rememberChoice(db: Db, lineId: number, foodId: number): Promise<void> {
  const line = await bornFrom(db, lineId);
  if (line) await db.run('INSERT OR REPLACE INTO food_match (name_key, state, brand, food_id) VALUES (?, ?, ?, ?)', [...matchKey(line), foodId]);
}

export async function knownChoice(db: Db, line: AiLine): Promise<number | null> {
  const row = await db.get<{ food_id: number }>('SELECT food_id FROM food_match WHERE name_key = ? AND state = ? AND brand = ?', matchKey(line));
  return row?.food_id ?? null;
}

// ------------------------------------------------------- Photos (D12)

/** Les photos encore citées par une entrée, une recette ou le dernier scan du frigo (F8) : les autres s'effacent au lancement. */
export async function keptPhotos(db: Db): Promise<string[]> {
  const rows = await db.all<{ photo_file: string }>(
    `SELECT photo_file FROM entry WHERE photo_file IS NOT NULL
     UNION SELECT photo_file FROM recipe WHERE photo_file IS NOT NULL
     UNION SELECT p.value ->> 'file' FROM app_state s, json_each(s.value, '$.photos') p WHERE s.key = '${FRIDGE_SCAN}'
     UNION SELECT value ->> '$.value.recipe.photo' FROM app_state WHERE key = 'draft.link' AND value ->> '$.value.recipe.photo' IS NOT NULL`,
  );
  return rows.map((row) => row.photo_file);
}
