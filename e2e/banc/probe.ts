import type { Db, SqlValue } from '../../src/db/db.ts';

const VALUES: SqlValue[] = [
  ...[null, 0, 1, -1, 3.5, 0.1 + 0.2, 2 ** 31, 2 ** 40, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER, 1e300, 1e-300],
  ...['', 'Œuf poché, crème brûlée', "l'œuf", 'deux\nlignes', '🍳', '1'],
  ...[new Uint8Array(), new Uint8Array([0, 255, 16])],
];

/**
 * Passe la même suite de requêtes à n'importe quel moteur. Node et le navigateur doivent rendre exactement la même chose :
 * sinon, un test vert dans Node ne dirait rien de l'appli.
 */
export async function probe(db: Db): Promise<unknown[]> {
  const seen: unknown[] = [];
  const note = async (job: Promise<unknown>) =>
    seen.push(await job.then(plain, (error: Error) => ({ error: error instanceof Error && error.message })));

  await db.script('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT NOT NULL UNIQUE, n INTEGER CHECK (n > 0), r REAL) STRICT');
  for (const value of VALUES) await note(db.all('SELECT ? AS v, typeof(?1) AS type', [value]));
  await note(db.all("SELECT 9007199254740991 AS big, 1 AS one, 1.5 AS real, x'00ff' AS bytes, NULL AS nothing, 'é' AS text"));
  await note(db.all('SELECT ? / 2 AS half, ? * 100 / ? AS share', [3, 1, 3]));
  await note(db.all('SELECT 9007199254740993 AS big'));
  await note(db.all('SELECT 1 AS a, 2 AS a'));
  await note(db.all('SELECT ? AS a, ? AS b', ['seul']));
  await note(db.all('SELECT ? AS a', ['un', 'de trop']).then(() => 'accepté', () => 'refusé'));

  await note(db.run('INSERT INTO t (v, n, r) VALUES (?, ?, ?)', ['a', 3, 3]));
  await note(db.run('INSERT INTO t (id, v) VALUES (?, ?)', [2 ** 40, 'b']));
  await note(db.run('UPDATE t SET r = 0'));
  await note(db.batch('INSERT INTO t (v) VALUES (?)', [['c'], ['d'], ['e']]));
  await note(db.batch('INSERT INTO t (v) VALUES (?)', []));
  await note(db.batch('INSERT INTO t (v, n) VALUES (?, ?)', [['long', 7], ['court']]));
  await note(db.all("SELECT v, n FROM t WHERE v IN ('long', 'court')"));
  await note(db.all('INSERT INTO t (v) VALUES (?) RETURNING v, n', ['f']));
  await note(db.get('SELECT v FROM t WHERE v = ?', ['absent']));
  await note(db.all('SELECT * FROM t ORDER BY id LIMIT ?', [3]));

  await note(db.run('INSERT INTO t (v) VALUES (?)', ['a']));
  await note(db.run('INSERT INTO t (v) VALUES (?)', [null]));
  await note(db.run('INSERT INTO t (v, n) VALUES (?, ?)', ['z', -1]));
  await note(db.run('INSERT INTO t (v, n) VALUES (?, ?)', ['z', 1.5]));
  await note(db.batch('INSERT INTO t (v) VALUES (?)', [['g'], ['a']]));
  await note(db.all('SELECT * FROM absente'));
  await note(db.script('CREATE TABLE u (a); SELEC 1'));
  await note(db.all('SELECT count(*) AS n FROM t'));
  await note(db.all('SELECT count(*) AS n FROM u'));
  return seen;
}

/** Un résultat écrit en toutes lettres : type des octets et des objets compris. */
function plain(value: unknown): unknown {
  if (value === undefined) return 'rien';
  if (value instanceof Uint8Array) return `octets : ${[...value]}`;
  if (Array.isArray(value)) return value.map(plain);
  if (value === null || typeof value !== 'object') return Object.is(value, -0) ? '-0' : value;
  const kind = Object.getPrototypeOf(value) === Object.prototype ? {} : { kind: 'objet particulier' };
  return { ...kind, ...Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)])) };
}
