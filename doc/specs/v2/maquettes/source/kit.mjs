// Kit de la V2 : thèmes, icônes de l'appli, composants. Tout sort en HTML avec des styles en ligne.
// Les images se lisent dans ../images ; pour le canevas en ligne, `adresses` donne l'adresse de chacune.
export const adresses = {};
export const used = new Set();
const asset = (chemin) => {
  used.add(chemin);
  return adresses[chemin] ?? `../images/${chemin}`;
};

/* ------------------------------------------------------------------ Thème : clair, toujours */
/** Six familles, six sens : matin beurre, midi ciel, soir lavande ; protéines rose, glucides sauge, lipides noisette. L'orange, lui, ne sert qu'aux actions. */
export const clair = {
  name: 'clair',
  bg: '#FAF7F2', glow: 'radial-gradient(130% 400px at 50% -130px, rgba(244,168,114,.36), rgba(244,168,114,0))',
  card: '#FFFFFF', fill: '#F3EADF', line: '#EDE4D9', empty: '#F0E6DA', ink: '#26222E', ink2: '#6B6271',
  accent: '#F7A36C', onAccent: '#26222E', bar: '#FFFFFF', vide: '#FAF7F2', trait: '#DCD2C5',
  shadow: '0 1px 2px rgba(74,52,30,.05), 0 10px 26px rgba(74,52,30,.08)',
  peach: { soft: '#FBE9DB', tile: '#F5D7BE', mid: '#EF9A5F', deep: '#87420F', vif: '#D8712C' },
  rose: { soft: '#FBE7E7', tile: '#F2CDCE', mid: '#E28D94', deep: '#8A2F3E', vif: '#CC5D69' },
  sage: { soft: '#ECEFD8', tile: '#D6DBB4', mid: '#9FAE5E', deep: '#47541A', vif: '#74853A' },
  lav: { soft: '#EAEAF6', tile: '#CFD0E8', mid: '#918FCD', deep: '#423F88', vif: '#6F6CB8' },
  butter: { soft: '#FBF1D3', tile: '#F4E1A8', mid: '#E2B844', deep: '#664B04' },
  repere: { soft: '#F8F2EA', tile: '#F0E6DA', mid: '#6B6271', deep: '#55505C', vif: '#6B6271' },
  noisette: { soft: '#F6EDE0', tile: '#EAD8BF', mid: '#C0935C', deep: '#5B3F14', vif: '#A0743A' },
  sky: { soft: '#E2EEF4', tile: '#C6DEE9', mid: '#7DB1CD', deep: '#1D5069' },
};
/* ------------------------------------------------------------------ Outils */
const UNITLESS = new Set(['fontWeight', 'lineHeight', 'opacity', 'flex', 'flexGrow', 'flexShrink', 'zIndex', 'order']);
export const css = (o) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}: ${typeof v === 'number' && !UNITLESS.has(k) ? `${v}px` : v}`)
    .join('; ');
const flat = (c) => c.flat(9).filter((x) => x !== undefined && x !== null && x !== false).join('');
export const el = (tag, attrs, ...children) => {
  const { style, ...rest } = attrs;
  const a = Object.entries(rest).filter(([, v]) => v !== undefined && v !== false).map(([k, v]) => ` ${k}="${v}"`).join('');
  return `<${tag}${a}${style ? ` style="${css(style)}"` : ''}>${flat(children)}</${tag}>`;
};
export const div = (style, ...c) => el('div', { style }, ...c);
export const span = (style, ...c) => el('span', { style }, ...c);
/** Une rangée, une colonne : flex et gap partout. */
export const row = (style, ...c) => div({ display: 'flex', alignItems: 'center', ...style }, ...c);
export const col = (style, ...c) => div({ display: 'flex', flexDirection: 'column', ...style }, ...c);
export const a = (href, style, ...c) => el('a', { href, style: { color: 'inherit', textDecoration: 'none', display: 'block', ...style } }, ...c);
const RAZ = { border: '0', background: 'transparent', padding: '0', margin: '0', font: 'inherit', color: 'inherit', textAlign: 'inherit', cursor: 'pointer' };
export const btn = (label, style, ...c) => el('button', { type: 'button', 'aria-label': label, style: { ...RAZ, ...style } }, ...c);
export const txt = (size, weight, color, text, more = {}) =>
  div({ fontSize: size, fontWeight: weight, color, lineHeight: size >= 24 ? 1.12 : 1.3, letterSpacing: size >= 20 ? '-0.03em' : '-0.01em', ...more }, text);
export const nb = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

/* ------------------------------------------------------------------ Icônes de l'appli */
const S = (d) => `<path d="${d}" fill="currentColor" stroke="none" fill-rule="evenodd"></path>`;
const P = (d) => `<path d="${d}"></path>`;
const C = (cx, cy, r, f) => `<circle cx="${cx}" cy="${cy}" r="${r}"${f ? ' fill="currentColor" stroke="none"' : ''}></circle>`;
const R = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"></rect>`;
const STAR = 'm12 4 2.35 4.95 5.4.7-3.95 3.75.98 5.4L12 16.2l-4.78 2.6.98-5.4L4.25 9.65l5.4-.7Z';
const I = {
  plus: P('M12 5v14M5 12h14'), minus: P('M5 12h14'), close: P('m6.5 6.5 11 11m0-11-11 11'), check: P('m5 12.8 4.4 4.4L19 7.6'),
  back: P('M14.8 5 8 12l6.8 7'), next: P('M9.2 5 16 12l-6.8 7'), down: P('m5.5 9.2 6.5 6.6 6.5-6.6'),
  more: C(5.2, 12, 1.5, 1) + C(12, 12, 1.5, 1) + C(18.8, 12, 1.5, 1),
  search: C(10.6, 10.6, 6.4) + P('m15.4 15.4 4.4 4.4'),
  copy: R(8.8, 8.8, 11, 11, 3) + P('M5.6 15A2.4 2.4 0 0 1 4.2 13V7.2a3 3 0 0 1 3-3H13a2.4 2.4 0 0 1 2.1 1.4'),
  again: P('M19.4 12.4A7.4 7.4 0 1 1 17 6.6l2.2 2M19.4 4.4v4.3h-4.3'),
  edit: P('m4.8 19.2 1-4.3L15.6 5a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8l-9.9 9.8ZM13.8 7l3.2 3.2'),
  clock: C(12, 12, 7.8) + P('M12 7.6V12l2.9 2'),
  home: P('m4 11.4 8-7 8 7M6.2 9.6v7.6a2.6 2.6 0 0 0 2.6 2.6h6.4a2.6 2.6 0 0 0 2.6-2.6V9.6'),
  progress: P('M4.4 19.6h15.2M5.2 14.8 9.8 10l3.6 3.2L19 6.4'),
  settings: P('M4.4 8h7.8M17.2 8h2.4M4.4 16h2.4M11.8 16h7.8') + C(14.7, 8, 2.5) + C(9.3, 16, 2.5),
  barcode: P('M4 8.2V6.8A2.8 2.8 0 0 1 6.8 4h1.4M15.8 4h1.4A2.8 2.8 0 0 1 20 6.8v1.4M20 15.8v1.4a2.8 2.8 0 0 1-2.8 2.8h-1.4M8.2 20H6.8A2.8 2.8 0 0 1 4 17.2v-1.4M8 8.6v6.8M10.7 8.6v6.8M13.3 8.6v6.8M16 8.6v6.8'),
  scan: P('M4 8.2V6.8A2.8 2.8 0 0 1 6.8 4h1.4M15.8 4h1.4A2.8 2.8 0 0 1 20 6.8v1.4M20 15.8v1.4a2.8 2.8 0 0 1-2.8 2.8h-1.4M8.2 20H6.8A2.8 2.8 0 0 1 4 17.2v-1.4M7.6 12h8.8'),
  camera: P('m8.4 6.6.9-1.5A1.8 1.8 0 0 1 10.9 4.2h2.2a1.8 1.8 0 0 1 1.6.9l.9 1.5h1.6a2.8 2.8 0 0 1 2.8 2.8v7.2a2.8 2.8 0 0 1-2.8 2.8H6.8A2.8 2.8 0 0 1 4 16.6V9.4a2.8 2.8 0 0 1 2.8-2.8Z') + C(12, 12.8, 3.4),
  gallery: R(4, 4.6, 16, 14.8, 3.4) + C(9, 9.6, 1.5) + P('m4.4 16.4 3.7-3.3a1.6 1.6 0 0 1 2.1 0l2.6 2.3 1.9-1.7a1.6 1.6 0 0 1 2.1 0l2.9 2.5'),
  label: R(6, 3.8, 12, 16.4, 2.8) + P('M9.2 8h5.6M9.2 12h5.6M9.2 16h2.8'),
  star: P(STAR), starred: `<path d="${STAR}" fill="currentColor"></path>`,
  recipe: P('M5 11h14v4.8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4ZM3.2 11h17.6M9.6 7.8c-1.1-1.3 1.1-2 0-3.6M14.4 7.8c-1.1-1.3 1.1-2 0-3.6'),
  scale: R(4.4, 4.8, 15.2, 14.4, 3.8) + P('M8.4 10.2a5 5 0 0 1 7.2 0M12 11.4l1.5-3'),
  fridge: R(6, 3.4, 12, 17.2, 3) + P('M6 9.8h12M9 6.2v1.4M9 12.4v2.8'),
  people: C(9.2, 8.4, 3.1) + P('M3.6 18.8a5.6 5.6 0 0 1 11.2 0M15.6 5.8a3.1 3.1 0 0 1 0 5.4M17.4 14.2a5.6 5.6 0 0 1 3 4.6'),
  link: P('M9.4 14.6l5.2-5.2M10.8 7.2l1.5-1.5a4 4 0 0 1 5.7 5.7l-1.5 1.5M13.2 16.8l-1.5 1.5A4 4 0 0 1 6 12.6l1.5-1.5'),
  flame: S('M12.6 2.6c.5 3-1 4.7-2.6 6.5-.5-.9-.8-1.5-.9-2.3C6.7 8.7 5 11.3 5 14.2c0 4 3.1 7.2 7 7.2s7-3.2 7-7.2c0-4.6-3.3-8.4-6.4-11.6Zm-.5 16.2c-1.8 0-3.1-1.3-3.1-3 0-1.9 1.5-2.9 2.7-4.7 1.7 1.6 3.4 3 3.4 4.9 0 1.6-1.3 2.8-3 2.8Z'),
  protein: S('M14.3 3.2c3.7-.3 6.7 2.6 6.5 6.3-.2 3.9-3.5 6.7-7.3 6.6l-3-.1-2.2 2.2c.5 1.2-.1 2.5-1.3 2.8-.9.2-1.7-.3-2-1.1-.8-.3-1.3-1.1-1.1-2 .3-1.2 1.6-1.8 2.8-1.3L8 13.5l-.1-3c-.1-3.8 2.6-7 6.4-7.3Z'),
  carbs: P('M12 21.4V9') + S('M12 2.3c1.7 1.7 1.7 3.9 0 5.6-1.7-1.7-1.7-3.9 0-5.6ZM11.2 12.3c-2.7.2-4.5-1.5-4.5-4.2 2.7-.1 4.5 1.5 4.5 4.2ZM12.8 12.3c0-2.7 1.8-4.3 4.5-4.2 0 2.7-1.8 4.4-4.5 4.2ZM11.2 17.5c-2.7.2-4.5-1.5-4.5-4.2 2.7-.1 4.5 1.5 4.5 4.2ZM12.8 17.5c0-2.7 1.8-4.3 4.5-4.2 0 2.7-1.8 4.4-4.5 4.2Z'),
  fat: S('M12 2.4c2.2 0 3.3 1.9 3.8 4.3.6 2.6 2.9 4.4 2.9 8 0 3.9-3 6.9-6.7 6.9s-6.7-3-6.7-6.9c0-3.6 2.3-5.4 2.9-8C8.7 4.3 9.8 2.4 12 2.4Zm0 9.3a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z'),
  sugars: S('M12 2.8 19.8 7 12 11.2 4.2 7ZM3.6 8.6l7.6 4.1v8.4l-7.6-4.2Zm16.8 0-7.6 4.1v8.4l7.6-4.2Z'),
  salt: S('M8.3 6.6a3.7 3.7 0 0 1 7.4 0v.6H8.3Zm-.5 2h8.4l1.6 10.3a2.3 2.3 0 0 1-2.3 2.6h-7a2.3 2.3 0 0 1-2.3-2.6ZM10.6 4.7a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4Zm2.8 0a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4Z'),
  fiber: S('M20.4 3.8c.5 9.6-3.6 15.3-10.6 14.8-1.3-.1-2.4-.5-3.3-1.1l-1.6 2.7a.9.9 0 0 1-1.5-.9C5.6 15 8.6 11.9 13 9.7c-4.2 1-7.2 3-9.1 5.8C2.6 8.8 9.6 3.9 20.4 3.8Z'),
};
export const icon = (name, size = 22, color, stroke = 1.9) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: block; flex: none${color ? `; color: ${color}` : ''}">${I[name]}</svg>`;

/* ------------------------------------------------------------------ Images */
/** Une assiette détourée, posée avec son ombre. */
export const plat = (key, size, alt = '', more = {}) =>
  `<img src="${asset(`plats/${key}.webp`)}" alt="${alt}" style="${css({ display: 'block', flex: 'none', width: size, height: size, borderRadius: '50%', boxShadow: `0 ${Math.round(size * 0.07)}px ${Math.round(size * 0.14)}px -${Math.round(size * 0.04)}px rgba(56,34,14,.45)`, ...more })}">`;
/** Un aliment détouré. */
export const ing = (key, size, alt = '', more = {}) =>
  `<img src="${asset(`aliments/${key}.webp`)}" alt="${alt}" style="${css({ display: 'block', flex: 'none', width: size, height: size, objectFit: 'contain', filter: `drop-shadow(0 ${Math.max(2, Math.round(size * 0.06))}px ${Math.max(2, Math.round(size * 0.07))}px rgba(56,34,14,.24))`, ...more })}">`;
/** L'emballage d'un produit, tel que le donne Open Food Facts. */
export const produit = (key, style, alt = '') => `<img src="${asset(`produits/${key}.jpg`)}" alt="${alt}" style="${css({ display: 'block', objectFit: 'cover', ...style })}">`;
export const photo = (key, style, alt = '') => `<img src="${asset(`${key}.jpg`)}" alt="${alt}" style="${css({ display: 'block', objectFit: 'cover', ...style })}">`;

/** Le repli, quand un aliment n'a pas de photo : le dessin déjà dans l'appli (src/core/emoji.ts). */
export const dessin = (emoji, size = 28) => span({ fontSize: size, lineHeight: 1, fontFamily: "'Apple Color Emoji', 'Segoe UI Emoji', sans-serif" }, emoji);

/* ------------------------------------------------------------------ Jauge à blocs : la signature de la V2 */
const pt = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy - r * Math.sin((deg * Math.PI) / 180)].map((v) => v.toFixed(2)).join(' ');
/** Ce qui dépasse, partout : l'encre hachurée. Ni rouge, ni couleur de repas. */
export const HACHURES = '<defs><pattern id="hachures" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#26222E"></rect><rect width="2.6" height="7" fill="#FAF7F2"></rect></pattern></defs>';
export const hachures = 'repeating-linear-gradient(-45deg, #26222E 0 4px, #FAF7F2 4px 6px)';
/** n blocs arrondis le long d'un arc, de gauche à droite. color(i) : une couleur, 'vide' (ce qui reste) ou 'trop' (ce qui dépasse). */
export function blocs({ cx, cy, ro, ri, from = 195, to = -15, n, gap = 2.6, soft = 7, color, vide = '#FAF7F2', trait = '#DCD2C5' }) {
  const step = (from - to) / n;
  const un = (i, c, rentre) => {
    const k = soft / 2;
    const [O, N] = [ro - k - rentre, ri + k + rentre];
    const [dO, dI] = [((k + rentre) / ro) * 57.3, ((k + rentre) / ri) * 57.3];
    const a0 = from - i * step - gap / 2;
    const a1 = from - (i + 1) * step + gap / 2;
    return `<path d="M${pt(cx, cy, O, a0 - dO)}A${O} ${O} 0 0 1 ${pt(cx, cy, O, a1 + dO)}L${pt(cx, cy, N, a1 + dI)}A${N} ${N} 0 0 0 ${pt(cx, cy, N, a0 - dI)}Z" fill="${c}" stroke="${c}" stroke-width="${soft}" stroke-linejoin="round"></path>`;
  };
  return Array.from({ length: n }, (_, i) => {
    const c = color(i);
    if (c === 'vide') return un(i, trait, 0) + un(i, vide, 1.7);
    return un(i, c === 'trop' ? 'url(#hachures)' : c, 0);
  }).join('');
}
export const svg = (w, h, inner, label) =>
  `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} style="display: block">${inner}</svg>`;
/** La même jauge, à plat : color(i) comme dans blocs. */
export const bande = (t, n, color, h = 12, gap = 3) =>
  row({ gap, width: '100%' }, Array.from({ length: n }, (_, i) => { const c = color(i); return div({ flex: 1, height: h, boxSizing: 'border-box', borderRadius: h / 2.4, background: c === 'vide' ? t.vide : c === 'trop' ? hachures : c, border: c === 'vide' ? `1.7px solid ${t.trait}` : undefined }); }));
export const barre = (n, done, on, off, h = 12, gap = 4) =>
  row({ gap, width: '100%' }, Array.from({ length: n }, (_, i) => div({ flex: 1, height: h, borderRadius: h / 2.4, background: i < done ? on : off })));
/** Une macro en mode réduit : ce qui est mangé, puis du vide ; au-delà de la cible, des hachures. */
export const filet = (t, ratio, tone, h = 9) => {
  const plein = ratio > 1 ? 100 / ratio : ratio * 100;
  return div({ position: 'relative', height: h, borderRadius: h / 2, overflow: 'hidden', boxSizing: 'border-box', background: ratio > 1 ? hachures : t.vide, border: ratio > 1 ? undefined : `1.7px solid ${t.trait}` },
    div({ position: 'absolute', left: ratio > 1 ? 0 : -2, top: -2, bottom: -2, width: `${plein.toFixed(1)}%`, background: tone.mid, borderRadius: h / 2 }));
};

/** L'anneau et son pictogramme, comme dans l'appli. */
export const anneau = (ratio, name, tone, size = 46, track = '#FFFFFF', under) => {
  const len = 276.46;
  const part = ratio > 1 ? 1 / ratio : ratio;
  const arc = (l, from, stroke) => `<circle cx="50" cy="50" r="44" stroke="${stroke}" stroke-width="10" ${ratio > 1 ? '' : 'stroke-linecap="round" '}stroke-dasharray="${l.toFixed(1)} ${len}" stroke-dashoffset="${(-from).toFixed(1)}" transform="rotate(-90 50 50)"></circle>`;
  return div(
    { position: 'relative', width: size, height: size, flex: 'none', display: 'grid', placeItems: 'center', color: tone.deep },
    `<svg width="${size}" height="${size}" viewBox="0 0 100 100" fill="none" aria-hidden="true" style="position: absolute; left: 0; top: 0">${ratio > 1 ? HACHURES : ''}<circle cx="50" cy="50" r="${under ? 50 : 0}" fill="${under ?? 'none'}"></circle><circle cx="50" cy="50" r="44" stroke="${track}" stroke-width="10"></circle>${ratio > 1 ? arc(len * (1 - part) - 5, len * part + 2.5, 'url(#hachures)') : ''}${arc(len * part, 0, tone.mid)}</svg>`,
    div({ position: 'relative' }, icon(name, Math.round(size * 0.44))),
  );
};

/* ------------------------------------------------------------------ Écran, onglets, cartes */
export const ecran = (t, ...c) =>
  div(
    { position: 'relative', overflow: 'hidden', width: 390, height: 844, boxSizing: 'border-box', background: `${t.glow}, ${t.bg}`, color: t.ink, fontFamily: "'Manrope', -apple-system, 'Segoe UI', sans-serif", fontSize: 15, lineHeight: 1.35, fontVariantNumeric: 'tabular-nums' },
    ...c,
  );
export const corps = (style, ...c) => col({ position: 'absolute', left: 0, right: 0, top: 54, padding: '0 16px', boxSizing: 'border-box', ...style }, ...c);
const ONGLETS = [['Accueil', 'home', 'Main.dc.html'], ['Recettes', 'recipe', 'Recettes.dc.html'], ['Analyse', 'progress', 'Analyse.dc.html'], ['Réglages', 'settings', null]];
export const onglets = (t, actif) =>
  div(
    { position: 'absolute', left: 0, right: 0, bottom: 0, height: 128, display: 'flex', alignItems: 'flex-end', gap: 12, padding: '0 16px 24px', boxSizing: 'border-box', background: `linear-gradient(to top, ${t.bg} 34%, ${t.bg}00)` },
    row(
      { flex: 1, height: 64, padding: 5, boxSizing: 'border-box', borderRadius: 32, background: t.bar, boxShadow: `0 0 0 1px ${t.line}, 0 8px 24px rgba(56,34,14,.12)` },
      ONGLETS.map(([label, ic, href]) => {
        const on = label === actif;
        const style = { flex: 1, height: 54, borderRadius: 27, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, fontSize: 11, fontWeight: 700, color: on ? t.ink : t.ink2, background: on ? t.peach.tile : 'transparent' };
        return href ? a(href, style, icon(ic, 23), label) : btn(label, style, icon(ic, 23), label);
      }),
    ),
    a('Ajouter.dc.html', { width: 64, height: 64, borderRadius: 32, background: t.accent, color: t.onAccent, display: 'grid', placeItems: 'center', boxShadow: '0 10px 22px rgba(214,122,62,.38)' }, icon('plus', 28, null, 2.3), span({ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }, 'Ajouter')),
  );
export const carte = (t, style, ...c) => div({ background: t.card, borderRadius: 24, boxShadow: t.shadow, boxSizing: 'border-box', ...style }, ...c);
export const rond = (t, name, label, more = {}, href) => {
  const style = { width: 44, height: 44, borderRadius: 22, background: t.card, color: t.ink, display: 'grid', placeItems: 'center', boxShadow: t.shadow, flex: 'none', ...more };
  return href ? a(href, style, icon(name, 21), span({ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }, label)) : btn(label, style, icon(name, 21));
};
export const titre = (t, text, droite) => row({ justifyContent: 'space-between', gap: 12 }, txt(19, 800, t.ink, text), droite);
export const pastille = (bg, color, text, more = {}) =>
  span({ display: 'inline-flex', alignItems: 'center', gap: 5, height: 28, padding: '0 11px', borderRadius: 14, background: bg, color, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', ...more }, text);
/** Trois pictogrammes et leurs grammes. */
export const macros = (t, p, g, l, size = 13) =>
  row({ gap: 11, fontSize: size, fontWeight: 600, color: t.ink2 },
    [['protein', p, t.rose], ['carbs', g, t.sage], ['fat', l, t.noisette]].map(([n, v, tone]) => row({ gap: 3 }, icon(n, 15, tone.vif), `${v} g`)));
/** Une tuile de macro : pastel, rond blanc, anneau. */
export const tuileMacro = (t, tone, name, value, label, sous, ratio) =>
  col(
    { flex: 1, minWidth: 0, alignItems: 'center', gap: 1, padding: '13px 6px 12px', boxSizing: 'border-box', borderRadius: 24, background: tone.tile, textAlign: 'center' },
    anneau(ratio, name, tone, 52, 'rgba(255,255,255,.55)', '#FFFFFF'),
    txt(21, 800, t.ink, value, { marginTop: 7 }),
    txt(13, 700, t.ink, label),
    sous && txt(12, 600, tone.deep, sous),
  );
