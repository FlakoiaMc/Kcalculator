import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, mock, test } from 'node:test';
import { fetchProduct, OffError, readsLeft, searchOnline } from './client.ts';

const file = (name: string) => readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8');
const CODE = '3175680011480';
let calls: URL[];
let respond: (url: URL, signal: AbortSignal) => Promise<Response> | Response;
let now = Date.now();
mock.method(Date, 'now', () => now);
mock.method(globalThis, 'fetch', async (url: string, { signal }: RequestInit) => {
  calls.push(new URL(url));
  return respond(new URL(url), signal!);
});
beforeEach(() => {
  calls = [];
  now += 61_000; // les limites repartent de zéro
  respond = () => new Response(file('biscuit'));
});
const failure = (reason: OffError['reason'], retryIn?: number) => (error: unknown) => {
  assert.ok(error instanceof OffError);
  assert.deepEqual([error.reason, error.retryIn], [reason, retryIn]);
  return true;
};

test('P3 un code se lit à l’adresse du PRD, l’appli se nomme', async () => {
  assert.equal((await fetchProduct(CODE))!.name, 'Sésame');
  const [{ origin, pathname, searchParams: query }] = calls as [URL];
  assert.equal(origin + pathname, `https://world.openfoodfacts.org/api/v3.6/product/${CODE}.json`);
  assert.deepEqual([query.get('cc'), query.get('lc'), query.get('app_name'), query.get('app_version')], ['fr', 'fr', 'KCalculator', '1.0']);
  assert.match(query.get('fields')!, /^code,.*product_quantity_unit,.*serving_quantity,.*nutrition,ingredients,categories_tags,food_groups_tags,image_front_small_url$/);
});

test('P3 produit inconnu : HTTP 404 ou « failure »', async () => {
  respond = () => new Response(file('inconnu'), { status: 404 });
  assert.equal(await fetchProduct('3000000000001'), null);
  respond = () => new Response(file('inconnu'));
  assert.equal(await fetchProduct('3000000000001'), null);
});

test('P3 chaque panne a son motif', async () => {
  const cases: [typeof respond, OffError['reason'], number?][] = [
    [() => Promise.reject(new TypeError('Failed to fetch')), 'offline'],
    [() => Promise.reject(new DOMException('', 'TimeoutError')), 'timeout'],
    [() => new Response('', { status: 503 }), 'server'],
    [() => new Response('<html>'), 'server'],
    [() => new Response('{"status":"autre"}'), 'server'],
    [() => new Response('', { status: 429, headers: { 'retry-after': '20' } }), 'busy', 20],
    [() => new Response('', { status: 429 }), 'busy', 60],
  ];
  for (const [answer, reason, retryIn] of cases) {
    now += 61_000;
    respond = answer;
    await assert.rejects(fetchProduct(CODE), failure(reason, retryIn));
  }
});

test('P3 au bout de 10 s, la lecture s’arrête, même au milieu de la réponse', async () => {
  const timeout = mock.method(AbortSignal, 'timeout', () => AbortSignal.abort(new DOMException('', 'TimeoutError')));
  respond = (_, signal) => Promise.reject(signal.reason);
  await assert.rejects(fetchProduct(CODE), failure('timeout'));
  assert.deepEqual(timeout.mock.calls[0]!.arguments, [10_000]);
  timeout.mock.restore();
  respond = () => new Response(new ReadableStream({ start: (body) => body.error(new DOMException('', 'TimeoutError')) }));
  await assert.rejects(fetchProduct(CODE), failure('timeout'));
});

test('P8 quinze lectures par minute : la seizième ne part pas et dit combien attendre', async () => {
  assert.equal(readsLeft(), 15);
  for (let i = 0; i < 15; i++) await fetchProduct(CODE);
  assert.equal(readsLeft(), 0);
  now += 40_500;
  await assert.rejects(fetchProduct(CODE), failure('busy', 20));
  assert.equal(calls.length, 15);
  now += 19_500;
  await fetchProduct(CODE);
  assert.equal(calls.length, 16);
});

test('P9 la recherche : adresse, filtre France, syntaxe Lucene neutralisée', async () => {
  respond = () => new Response(file('recherche'));
  const hits = await searchOnline('  skyr:0% "Siggi\'s" (vanille) AND a+b/c\\d ');
  const [{ origin, pathname, searchParams: query }] = calls as [URL];
  assert.equal(origin + pathname, 'https://search.openfoodfacts.org/search');
  assert.equal(query.get('q'), 'skyr 0% siggi\'s vanille and a b c d countries:"en:france"');
  assert.deepEqual([query.get('langs'), query.get('page_size'), query.get('fields')], ['fr', '20', 'code,product_name,brands,quantity']);
  assert.deepEqual(hits, [
    { code: '3250393486777', name: 'Skyr nature 850g', brand: 'Netto', quantity: '850 g' },
    { code: '5713507027450', name: 'Skyr citron', brand: null, quantity: '450 g' },
    { code: '3023290069462', name: 'Skyr & céréales', brand: "Siggi's", quantity: '2 x 140g' },
  ]);
});

test('P9 un résultat sans nom ou au code illisible est écarté, sans perdre les autres', async () => {
  const [good] = JSON.parse(file('recherche')).hits;
  respond = () => Response.json({ hits: [{ ...good, product_name: null }, { ...good, code: 'x' }, null, good, good] });
  assert.equal((await searchOnline('skyr')).length, 1);
  respond = () => Response.json({ detail: 'oups' });
  await assert.rejects(searchOnline('skyr'), failure('server'));
});

test('P9 dix recherches par minute, comptées à part ; rien à chercher, aucun appel', async () => {
  respond = () => new Response(file('recherche'));
  assert.deepEqual(await searchOnline(' (*) '), []);
  assert.equal(calls.length, 0);
  for (let i = 0; i < 10; i++) await searchOnline('skyr');
  await assert.rejects(searchOnline('skyr'), failure('busy', 60));
  assert.equal(calls.length, 10);
  assert.equal(readsLeft(), 15);
});
