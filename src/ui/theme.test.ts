/** L'habillage vient des jetons (partie 6 du PRD) : doc/specs/v2/maquettes/jetons.json fait foi. */
import assert from 'node:assert/strict';
import { globSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

const theme = readFileSync('src/ui/theme.css', 'utf8');
const tokens = JSON.parse(readFileSync('doc/specs/v2/maquettes/jetons.json', 'utf8')) as {
  [group in 'color' | 'pastel' | 'pastel-text' | 'shadow']: Record<string, string>;
} & {
  family: Record<string, Record<'tile' | 'solid' | 'text' | 'icon', string>>;
  over: { ink: string; stripe: string; angle: number; pitch: number; line: number };
  glow: string;
  text: Record<string, [px: number, weight: number, line: number, tracking: string]>;
  radius: Record<string, number>;
  size: Record<string, number>;
};

/** Le nom de chaque jeton dans theme.css, et sa valeur. Une taille de texte s'écrit en rem : 17 px au réglage normal d'iOS. */
function expected(): Map<string, string> {
  const all = new Map<string, string>();
  const each = <T>(group: Record<string, T>, add: (key: string, value: T) => void) => Object.entries(group).forEach(([key, value]) => add(key, value));
  each(tokens.color, (key, value) => all.set(key, value));
  each(tokens.family, (key, tones) => each(tones, (role, value) => all.set(role === 'solid' ? key : `${key}-${role}`, value)));
  each(tokens.pastel, (key, value) => all.set(`pastel-${key}`, value));
  each(tokens['pastel-text'], (key, value) => all.set(`on-${key}`, value));
  const { ink, stripe, angle, pitch, line } = tokens.over;
  all.set('over', `repeating-linear-gradient(${angle}deg, ${ink} 0 ${line}px, ${stripe} ${line}px ${pitch}px)`);
  all.set('glow', tokens.glow);
  each(tokens.text, (key, [px, weight, line, tracking]) => {
    all.set(`t-${key}`, `${weight} ${Number((px / 17).toFixed(4))}rem/${line} var(--font)`);
    all.set(`t-${key}-tracking`, tracking);
  });
  each(tokens.radius, (key, value) => all.set(`radius-${key}`, `${value}px`));
  each(tokens.shadow, (key, value) => all.set(key === 'veil' ? key : `shadow-${key}`, value));
  each(tokens.size, (key, value) => all.set(`size-${key}`, `${value}px`));
  return all;
}

test('E2 chaque jeton du design est dans theme.css, à la même valeur', () => {
  const written = new Map([...theme.matchAll(/^\s*--([\w-]+): (.*);$/gm)].map(([, name, value]) => [name!, value!]));
  const wrong = [...expected()].filter(([name, value]) => written.get(name) !== value).map(([name, value]) => `--${name} : ${value}, et non ${written.get(name)}`);
  assert.deepEqual(wrong, []);
});

test('E2 aucune couleur écrite hors de theme.css', () => {
  const colour = /#[\da-f]{3,8}\b(?![^(]*\))|\b(?:rgb|hsl)a?\(|:\s*(?:black|white|red|orange)\b/i;
  const found = globSync('src/**/*.{css,tsx}')
    .filter((file) => !file.endsWith('theme.css'))
    .flatMap((file) => readFileSync(file, 'utf8').split('\n').flatMap((line, i) => (colour.test(line) ? [`${file}:${i + 1} ${line.trim()}`] : [])));
  assert.deepEqual(found, []);
});

test('E2 une taille de texte est celle d’un jeton, bornée ou non ; seuls le kit et l’accueil suivent les maquettes au pixel', () => {
  const sizes = new Set(Object.values(tokens.text).map(([px]) => `${Number((px / 17).toFixed(4))}rem`));
  const found = globSync('src/**/*.css')
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => !/\/(theme\.css|kit\/.*|home\/.*|gallery\/.*)$/.test(file))
    .flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/font-size:[^;]*?([\d.]+rem)/g)].flatMap(([text, size]) => (sizes.has(size!) ? [] : [`${file} ${text}`])));
  assert.deepEqual(found, []);
});

test('E3 l’orange est réservé aux actions', () => {
  const users = globSync('src/**/*.css').filter((file) => /var\(--accent\)/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(users.map((file) => file.replaceAll('\\', '/')), ['src/ui/kit/Button.module.css']);
});

test('E1 une seule apparence, claire, jusque dans le manifeste', () => {
  const page = readFileSync('index.html', 'utf8');
  const { bg } = tokens.color;
  assert.doesNotMatch(theme + page, /prefers-color-scheme/);
  assert.match(theme, /color-scheme: light;/);
  assert.match(page, /<meta name="color-scheme" content="light" \/>/);
  assert.deepEqual([...page.matchAll(/name="theme-color" content="([^"]+)"/g)].map(([, value]) => value), [bg]);
  const config = readFileSync('vite.config.ts', 'utf8');
  for (const key of ['theme_color', 'background_color']) assert.ok(config.includes(`${key}: '${bg}'`), key);
});

test('E5 Manrope est embarquée, et la taille du texte reste celle d’iOS', () => {
  assert.ok(statSync('public/manrope.woff2').size < 30_000);
  assert.match(theme, /@font-face \{[^}]*font-weight: 500 800;/);
  const html = /^html \{[^}]*\}/m.exec(theme)![0];
  assert.match(html, /font: -apple-system-body;[^]*font-family: var\(--font\);/);
});
