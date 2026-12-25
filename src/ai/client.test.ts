import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { priceOf } from '../core/pricing.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { writeState } from '../db/state.ts';
import { connect, currentDb } from '../ui/live.ts';
import { startSpending } from '../ui/spending.ts';
import { AnswerError } from './answers.ts';
import { AiError, aiMessage, ask, checkKey, MODELS, trackSpending, type AiAnswer, type Spent } from './client.ts';
import { ANALYSIS, CHOICE, FRIDGE, LABEL, LINK, TRANSLATION } from './contract.ts';

const KEY = 'sk-ant-api03-Secret_123';

/** Ce que le serveur répond, ou 'silence' (jamais rien), 'coupure' (le réseau tombe), ou un geste suivi de silence. */
type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | 'silence' | 'coupure' | (() => void);
interface Call { at: number; headers: Record<string, string>; body: any; url: string }

let calls: Call[];
let page: EventTarget & { hidden: boolean };
const stored = new Map<string, string>();
const connection = { onLine: true };
globalThis.localStorage = {
  getItem: (name: string) => stored.get(name) ?? null,
  setItem: (name: string, value: string) => void stored.set(name, value),
  removeItem: (name: string) => void stored.delete(name),
} as Storage;
Object.defineProperty(globalThis, 'navigator', { value: connection });

beforeEach(async () => {
  calls = [];
  stored.clear();
  stored.set('kcal.key', KEY);
  connection.onLine = true;
  globalThis.document = page = Object.assign(new EventTarget(), { hidden: false }) as unknown as Document & typeof page;
  globalThis.window = new EventTarget() as unknown as typeof window;
  const db = openNode();
  await openSchema(db);
  connect(db);
});

const good = (text = '{"choix":[]}', more: object = {}): Reply => ({
  status: 200,
  body: { model: 'claude-rendu', content: [{ type: 'text', text }], stop_reason: 'end_turn', ...more },
});
const fail = (status: number, message = 'x', headers = {}, error_code?: string): Reply => ({
  status,
  headers,
  body: { type: 'error', error: { type: 'x', message, details: error_code ? { error_code } : null } },
});

/** Joue l'appel sur une horloge simulée, seconde par seconde. La dernière réponse se répète. */
async function play<T>(job: () => Promise<T>, ...replies: Reply[]): Promise<{ value?: T; error?: AiError; seconds: number }> {
  let seconds = 0;
  mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push({ at: seconds, url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) });
    const reply = replies[Math.min(calls.length, replies.length) - 1]!;
    if (reply === 'coupure') throw new TypeError(`Failed to fetch ${KEY}`);
    if (typeof reply === 'object')
      return new Response(typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body), { status: reply.status, headers: reply.headers ?? {} });
    return new Promise((_, reject) => {
      init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
      if (reply !== 'silence') reply();
    });
  });
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let outcome: { value?: T; error?: AiError } | undefined;
    job().then((value) => (outcome = { value }), (error) => (outcome = { error }));
    for (;;) {
      for (let turn = 0; turn < 10 && !outcome; turn++) await new Promise((next) => setImmediate(next));
      if (outcome) return { ...outcome, seconds };
      if (seconds > 300) throw new Error('toujours rien après 300 s');
      seconds++;
      mock.timers.tick(1000);
    }
  } finally {
    mock.timers.reset();
    mock.restoreAll();
  }
}
const choose = () => ask('choice', { text: '1. riz' });
const times = () => calls.map(({ at }) => at);

test('I2 la requête est celle du PRD : adresse, en-têtes, consignes, schéma, image puis texte', async () => {
  const photo = new Blob([new Uint8Array(100_000).fill(255)], { type: 'image/jpeg' });
  const { value } = await play(() => ask('photo', { text: 'sans sauce', photo }), good());
  assert.deepEqual(value, { json: { choix: [] }, model: 'claude-rendu' } satisfies AiAnswer);
  const [{ url, headers, body }] = calls as [Call];
  assert.equal(url, 'https://api.anthropic.com/v1/messages');
  assert.deepEqual(headers, {
    'x-api-key': KEY,
    'anthropic-version': '2026-10-21',
    'content-type': 'application/json',
    'anthropic-dangerous-direct-browser-access': 'true',
  });
  assert.deepEqual(body, {
    model: 'claude-sonnet-5-6',
    max_tokens: 8000,
    system: ANALYSIS.system,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: ANALYSIS.schema } },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: Buffer.alloc(100_000, 255).toString('base64') } },
        { type: 'text', text: 'sans sauce' },
      ],
    }],
  });
});

test('I2 sans texte, aucun bloc de texte vide ne part', async () => {
  for (const text of [undefined, '', '  ']) await play(() => ask('photo', { photo: new Blob(['x']), ...(text !== undefined && { text }) }), good());
  for (const { body } of calls) assert.deepEqual(body.messages[0].content.map(({ type }: { type: string }) => type), ['image']);
});

test('I2 chaque usage a ses consignes et son modèle ; app_state « ai.model » les change', async () => {
  const seen = async () => {
    calls = [];
    for (const usage of ['photo', 'label', 'text', 'choice'] as const) await play(() => ask(usage, { text: 'x' }), good());
    return calls.map(({ body }) => body.model);
  };
  const [sonnet, haiku] = ['claude-sonnet-5-6', 'claude-haiku-5-5'];
  assert.deepEqual(await seen(), [sonnet, sonnet, haiku, haiku]);
  assert.deepEqual(calls.map(({ body }) => body.system), [ANALYSIS, LABEL, ANALYSIS, CHOICE].map(({ system }) => system));
  await writeState(currentDb(), 'ai.model', { photo: haiku });
  assert.deepEqual(await seen(), [haiku, haiku, haiku, haiku]);
  await writeState(currentDb(), 'ai.model', { photo: 'inconnu', text: sonnet });
  assert.deepEqual(await seen(), [sonnet, sonnet, sonnet, sonnet]);
});

test('I20 le frigo part avec ses photos numérotées, au modèle et à l’effort d’une photo', async () => {
  await play(() => ask('fridge', { photos: [new Blob(['a']), new Blob(['b'])] }), good('{}'));
  const { model, max_tokens, system, output_config, messages, tools } = calls[0]!.body;
  assert.deepEqual([model, max_tokens, system, output_config.effort, tools], ['claude-sonnet-5-6', 8000, FRIDGE.system, 'medium', undefined]);
  assert.deepEqual(messages[0].content.map(({ type, text }: { type: string; text?: string }) => text ?? type), ['Photo 1 :', 'image', 'Photo 2 :', 'image']);
});

test('I21 une traduction part seule, au modèle du texte', async () => {
  await play(() => ask('translation', { text: 'Fry the onions.' }), good('{"etapes":[]}'));
  const { model, max_tokens, system, output_config, tools } = calls[0]!.body;
  assert.deepEqual([model, max_tokens, system, output_config.effort, tools], ['claude-haiku-5-5', 4000, TRANSLATION.system, 'low', undefined]);
});

test('I22 un lien part avec web_fetch, une lecture au plus ; la réponse est le dernier bloc de texte', async () => {
  const lu = { type: 'web_fetch_tool_result', tool_use_id: 'x', content: { type: 'web_fetch_result', url: 'https://a.fr' } };
  const content = [{ type: 'text', text: 'Je lis la page.' }, lu, { type: 'text', text: '{"statut":"ok"}' }];
  const { value } = await play(() => ask('link', { text: 'https://a.fr' }), good('', { content }));
  assert.deepEqual(value, { json: { statut: 'ok' }, model: 'claude-rendu' });
  const { model, system, tools } = calls[0]!.body;
  assert.deepEqual([model, system], ['claude-haiku-5-5', LINK.system]);
  assert.deepEqual(tools, [{ type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 1, max_content_tokens: 30_000 }]);
});

test('I22 une page que web_fetch ne lit pas : la réponse dit pourquoi', async () => {
  const content = [
    { type: 'web_fetch_tool_result', tool_use_id: 'x', content: { type: 'web_fetch_tool_result_error', error_code: 'url_not_allowed' } },
    { type: 'text', text: '{"statut":"pas_de_recette"}' },
  ];
  assert.equal((await play(() => ask('link', { text: 'x' }), good('', { content }))).value!.unread, 'url_not_allowed');
});

test('I22 le serveur rend la main au milieu : la même conversation reprend, une fois', async () => {
  const half = [{ type: 'server_tool_use', id: 'x', name: 'web_fetch', input: {} }];
  const pause = good('', { content: half, stop_reason: 'pause_turn' });
  assert.deepEqual((await play(() => ask('link', { text: 'x' }), pause, good('{}'))).value!.json, {});
  assert.deepEqual(calls[1]!.body.messages[1], { role: 'assistant', content: half });
  calls = [];
  assert.equal((await play(() => ask('link', { text: 'x' }), pause)).error!.reason, 'bad_answer');
  assert.equal(calls.length, 2);
});

test('I12 pas de réseau : rien ne part, ou l’appel coupé ne compte pas comme un essai', async () => {
  connection.onLine = false;
  assert.equal((await play(choose, good())).error!.reason, 'offline');
  assert.equal(calls.length, 0);
  connection.onLine = true;
  assert.equal((await play(choose, 'coupure')).error!.reason, 'offline');
  assert.equal(calls.length, 1);
});

test('I12 l’appli passe derrière, perd le réseau ou annule : l’appel s’arrête aussitôt', async () => {
  const user = new AbortController();
  const hide = () => ((page.hidden = true), page.dispatchEvent(new Event('visibilitychange')));
  const lose = () => window.dispatchEvent(new Event('offline'));
  for (const gesture of [lose, hide, () => user.abort()]) {
    page.hidden = false;
    calls = [];
    const { error, seconds } = await play(() => ask('text', { text: 'x' }, user.signal), gesture as () => void);
    assert.deepEqual([error!.reason, calls.length, seconds], ['offline', 1, 0]);
  }
});

test('I12 l’appli passe derrière entre deux relances : la suivante ne part pas', async () => {
  const user = new AbortController();
  const running = play(() => ask('text', { text: 'x' }, user.signal), fail(500));
  while (!calls.length) await new Promise((next) => setImmediate(next));
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal((await running).error!.reason, 'offline');
  assert.equal(calls.length, 1);
});

test('I12 clé absente : aucun appel', async () => {
  stored.clear();
  assert.equal((await play(choose, good())).error!.reason, 'no_key');
  assert.equal(calls.length, 0);
});

const CORS = 'CORS requests are not allowed for this Organization';
const SPACE = 'This API key is not scoped to a workspace';
for (const [name, reply, reason] of [
  ['401', fail(401), 'key_refused'],
  ['401, appels depuis une page web interdits', fail(401, CORS), 'blocked'],
  ['400, clé sans espace de travail', fail(400, SPACE), 'blocked'],
  ['403', fail(403), 'blocked'],
  ['402', fail(402), 'no_credit'],
  ['429 sans retry-after', fail(429), 'no_credit'],
  ['429, plafond du palier', fail(429, 'x', { 'retry-after': '3' }, 'enforced_spend_limit_reached'), 'no_credit'],
  ['400, plafond de l’organisation', fail(400, 'You have reached your specified API usage limits. You will…'), 'no_credit'],
  ['400, plafond de l’espace', fail(400, 'You have reached your specified workspace API usage limits.'), 'no_credit'],
  ['400, crédit épuisé', fail(400, 'Your credit balance is too low to access the API'), 'no_credit'],
  ['500, crédit épuisé', fail(500, 'Your credit balance is too low to access the API'), 'no_credit'],
  ['400', fail(400), 'refused'],
  ['404', fail(404), 'refused'],
  ['529 avec x-should-retry: false', fail(529, 'x', { 'x-should-retry': 'false', 'retry-after': '2' }), 'busy'],
  ['stop_reason refusal', good('', { stop_reason: 'refusal' }), 'refused'],
  ['stop_reason tool_use', good('{}', { stop_reason: 'tool_use' }), 'bad_answer'],
  ['stop_reason model_context_window_exceeded', good('{}', { stop_reason: 'model_context_window_exceeded' }), 'bad_answer'],
  ['stop_reason stop_sequence', good('{}', { stop_reason: 'stop_sequence' }), 'bad_answer'],
  ['stop_reason pause_turn', good('{}', { stop_reason: 'pause_turn' }), 'bad_answer'],
  ['JSON coupé', good('{"choix":'), 'bad_answer'],
  ['aucun bloc de texte', good('', { content: [] }), 'bad_answer'],
  ['200 illisible', { status: 200, body: '<html>' }, 'bad_answer'],
] as const)
  test(`I12 ${name} : ${reason}, sans relance`, async () => {
    const { error, seconds } = await play(choose, reply as Reply);
    assert.ok(error instanceof AiError);
    assert.deepEqual([error.reason, calls.length, seconds], [reason, 1, 0]);
  });

for (const status of [408, 409, 500, 503, 504, 529])
  test(`I12 ${status} : deux relances, à 5 puis 20 s, ensuite attente`, async () => {
    assert.equal((await play(choose, fail(status, 'x', {}))).error!.reason, 'busy');
    assert.deepEqual(times(), [0, 5, 25]);
  });

test('I12 une erreur passagère sans JSON se relance, et la réponse suivante est gardée', async () => {
  const { value } = await play(choose, { status: 503, body: '<html>' }, good());
  assert.deepEqual([value!.json, times()], [{ choix: [] }, [0, 5]]);
});

test('I12 retry-after fixe l’attente ; à la fin, retryIn la redonne', async () => {
  const { error } = await play(choose, fail(429, 'x', { 'retry-after': '7' }));
  assert.deepEqual([error!.reason, error!.retryIn, times()], ['busy', 7, [0, 7, 14]]);
});

test('I12 retry-after de plus d’une minute : l’attente revient à la file, pas à l’écran', async () => {
  const { error } = await play(choose, fail(529, 'x', { 'retry-after': '600' }));
  assert.deepEqual([error!.reason, error!.retryIn, times()], ['busy', 600, [0]]);
});

test('I12 429, schéma à compiler : relance, même sans retry-after', async () => {
  await play(choose, fail(429, 'x', {}, 'schema_compilation_rate_limit_exceeded'), good());
  assert.deepEqual(times(), [0, 5]);
});

test('I12 délai de 60 s dépassé : relancé comme une panne passagère', async () => {
  assert.equal((await play(() => ask('text', { text: 'riz' }), 'silence')).error!.reason, 'busy');
  assert.deepEqual(times(), [0, 65, 145]);
});

test('I7 I18 rien à temps pour la relecture ou le choix : pas de relance, leur repli sert', async () => {
  for (const [usage, limit] of [['check', 120], ['choice', 60]] as const) {
    calls = [];
    const { error, seconds } = await play(() => ask(usage, { text: 'riz' }), 'silence');
    assert.deepEqual([error!.reason, calls.length, seconds], ['busy', 1, limit]);
  }
});

test('I18 relecture en panne : une seule relance, et vite', async () => {
  const check = () => ask('check', { text: 'riz' });
  for (const [reply, expected] of [
    [fail(500), [0, 5]],
    [fail(529), [0, 5]],
    [fail(429, 'x', { 'retry-after': '3' }), [0, 3]],
    [fail(429, 'x', { 'retry-after': '30' }), [0]],
  ] as const) {
    calls = [];
    assert.equal((await play(check, reply)).error!.reason, 'busy');
    assert.deepEqual(times(), expected);
  }
  assert.ok((await play(check, fail(529), good())).value);
});

test('I12 max_tokens : une relance à 8 000, une seule', async () => {
  const cut = good('{"choix":[', { stop_reason: 'max_tokens' });
  assert.ok((await play(choose, cut, good())).value);
  assert.deepEqual(calls.map(({ body }) => body.max_tokens), [4000, 8000]);
  calls = [];
  assert.equal((await play(choose, cut)).error!.reason, 'bad_answer');
  assert.equal(calls.length, 2);
});

test('I12 schema_enforcement_failed : une relance, puis échec', async () => {
  const broken = good('', { stop_reason: 'schema_enforcement_failed' });
  assert.ok((await play(choose, broken, good())).value);
  calls = [];
  assert.equal((await play(choose, broken)).error!.reason, 'bad_answer');
  assert.equal(calls.length, 2);
});

test('I12 le JSON se lit dans le dernier bloc de texte, après un raisonnement', async () => {
  const content = [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Voici.' }, { type: 'text', text: '{"a":1}' }];
  assert.deepEqual((await play(choose, good('', { content }))).value!.json, { a: 1 });
});

test('I1 vérifier la clé : un mot à Haiku, un jeton, sans output_config ; tout HTTP 200 vaut succès', async () => {
  assert.equal((await play(() => checkKey(KEY), good('B', { stop_reason: 'max_tokens' }))).error, undefined);
  const { body, headers } = calls[0]!;
  assert.deepEqual(body, { model: 'claude-haiku-5-5', max_tokens: 1, messages: [{ role: 'user', content: 'Bonjour' }] });
  assert.equal(headers['x-api-key'], KEY);
});

test('I1 vérifier la clé ne relance pas : l’utilisateur attend devant l’écran', async () => {
  assert.equal((await play(() => checkKey(KEY), fail(529))).error!.reason, 'busy');
  assert.equal(calls.length, 1);
});

test('I1 une clé sk-ant-admin, ou qui n’en est pas une, est refusée sans appel', async () => {
  for (const key of ['sk-ant-admin01-abc', 'bonjour', 'sk-ant-é', '']) {
    const { error } = await play(() => checkKey(key), good());
    assert.equal(error!.reason, 'key_refused');
    assert.match(aiMessage(error), /^Clé refusée\./);
  }
  assert.equal(calls.length, 0);
});

test('I1 aucune erreur ne porte la clé, même si le navigateur ou le serveur la répète', async () => {
  for (const reply of ['coupure', fail(400, KEY), fail(401, KEY), fail(500, KEY), good(KEY)] as const) {
    const { error } = await play(choose, reply);
    const all = [error!.message, error!.stack, String(error!.cause), JSON.stringify(error), aiMessage(error)].join();
    assert.ok(!all.includes('Secret'), all);
  }
});

test('I12 chaque échec a sa phrase, celles du PRD mot pour mot', async () => {
  const said = async (reply: Reply) => aiMessage((await play(choose, reply)).error);
  assert.equal(await said(fail(401)), 'Clé refusée.');
  assert.equal(await said(fail(402)), 'Crédit épuisé ou plafond atteint.');
  assert.equal(await said(fail(401, CORS)), 'Ta clé est bonne, mais ton organisation interdit les appels depuis une page web.');
  assert.match(await said(fail(400, SPACE)), /espace de travail/);
  assert.equal(await said('coupure'), 'Pas de réseau.');
  assert.equal(await said(good('')), "L'analyse n'a pas abouti.");
  assert.equal(aiMessage(new AnswerError('lignes.0 (unrecognized_keys)')), "L'analyse n'a pas abouti.");
  assert.equal(aiMessage(new Error('technique')), "L'analyse n'a pas abouti.");
});

test('I19 chaque réponse dit son usage, son modèle et ses jetons, relances et cache compris ; un refus HTTP ne compte pas', async () => {
  const seen: Spent[] = [];
  trackSpending((spent) => seen.push(spent));
  try {
    const usage = { input_tokens: 10, cache_creation_input_tokens: 5, cache_read_input_tokens: 2, output_tokens: 7 };
    await play(choose, fail(500), good('{', { stop_reason: 'max_tokens', usage }), good(undefined, { usage: { input_tokens: 3, output_tokens: 1 } }));
    await play(() => checkKey(KEY), good(undefined, { usage: { input_tokens: 9, output_tokens: 1 } }));
  } finally {
    trackSpending(() => {});
  }
  assert.deepEqual(seen, [
    { purpose: 'choice', model: 'claude-rendu', input: 17, output: 7 },
    { purpose: 'choice', model: 'claude-rendu', input: 3, output: 1 },
    { purpose: 'key', model: 'claude-rendu', input: 9, output: 1 },
  ]);
  assert.ok(!JSON.stringify(seen).includes(KEY));
});

test('I19 chaque modèle au choix a son tarif', () => {
  for (const model of Object.keys(MODELS)) assert.notEqual(priceOf(model, 1, 1), null, model);
});

test('I19 l’appel s’écrit sans la clé ni le texte ; une écriture ratée ne casse pas l’analyse', async () => {
  startSpending();
  try {
    const reply = good(undefined, { model: 'claude-haiku-5-5', usage: { input_tokens: 1_000_000, output_tokens: 0 } });
    await play(choose, reply);
    const rows = await currentDb().all<{ usd: number }>('SELECT * FROM ai_call');
    assert.deepEqual(rows.map(({ usd }) => usd), [0.1]);
    assert.doesNotMatch(JSON.stringify(rows), /sk-ant|riz/);
    await currentDb().script('DROP TABLE ai_call');
    assert.deepEqual((await play(choose, reply)).value?.json, { choix: [] });
  } finally {
    trackSpending(() => {});
  }
});
