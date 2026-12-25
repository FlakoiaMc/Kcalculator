// Les codes du design, écrits une fois : couleurs du kit, textes, rayons, ombres, tailles. construire.mjs en tire ../jetons.css et ../jetons.json.
import { clair as t } from './kit.mjs';
import { BLOC } from './jour.mjs';

const famille = (f, bloc) => ({ tile: f.tile, solid: bloc ?? f.mid, text: f.deep, ...(f.vif && { icon: f.vif }) });
export const JETONS = {
  color: {
    bg: t.bg, card: t.card, raised: t.card, fill: t.fill, line: t.line, text: t.ink, 'text-2': t.ink2, accent: t.accent, 'on-accent': t.onAccent,
    empty: t.vide, 'empty-line': t.trait,
  },
  // Une famille, un sens : tile, le fond ; solid, la jauge, l'anneau ou le filet ; text, un texte sur le fond ; icon, un pictogramme sur du blanc.
  family: {
    morning: famille(t.butter, BLOC.Matin), noon: famille(t.sky, BLOC.Midi), evening: famille(t.lav, BLOC.Soir),
    protein: famille(t.rose), carbs: famille(t.sage), fat: famille(t.noisette), guide: famille(t.repere),
  },
  pastel: { peach: t.peach.tile, rose: t.rose.tile, sage: t.sage.tile, lavender: t.lav.tile, butter: t.butter.tile, sky: t.sky.tile, hazelnut: t.noisette.tile },
  // Texte posé sur le pastel du même nom : 4,5 pour 1 au moins.
  'pastel-text': { peach: t.peach.deep, rose: t.rose.deep, sage: t.sage.deep, lavender: t.lav.deep, butter: t.butter.deep, sky: t.sky.deep, hazelnut: t.noisette.deep },
  over: { ink: t.ink, stripe: t.vide, angle: -45, pitch: 6, line: 4 },
  glow: t.glow,
  // px au réglage normal d'iOS (17 px) ; graisse ; interligne ; espacement.
  text: {
    giant: [68, 800, 1, '-0.05em'], big: [48, 800, 1, '-0.05em'], screen: [28, 800, 1.12, '-0.03em'], title: [25, 800, 1.12, '-0.03em'], number: [21, 800, 1.3, '-0.03em'],
    section: [19, 800, 1.3, '-0.01em'], strong: [16, 800, 1.3, '-0.01em'], body: [15, 700, 1.3, '-0.01em'], quiet: [13, 600, 1.3, '-0.01em'], small: [12, 600, 1.3, '-0.01em'], tab: [11, 700, 1.3, '-0.01em'],
  },
  radius: { sheet: 34, section: 30, card: 26, tile: 24, thumb: 18, block: 5, pill: 999 },
  shadow: {
    card: t.shadow, bar: `0 0 0 1px ${t.line}, 0 8px 24px rgba(56,34,14,.12)`, plus: '0 10px 22px rgba(214,122,62,.38)', band: '0 8px 22px rgba(74,52,30,.10)', sheet: '0 -14px 40px rgba(30,18,8,.22)', veil: 'rgba(38,26,18,.42)',
  },
  size: { page: 16, gap: 10, touch: 44, button: 54, plus: 64, tabbar: 64, thumb: 84, plate: 296 },
  gauge: { width: 326, height: 194, cx: 163, cy: 153, outer: 150, inner: 113, from: 195, to: -15, blocks: 20, gap: 2.6, corner: 7, bandHeight: 13, bandGap: 3, lineHeight: 9 },
};

const rem = (px) => `${+(px / 17).toFixed(4)}rem`;
export const css = () => {
  const l = [];
  const v = (nom, valeur) => l.push(`  --${nom}: ${valeur};`);
  for (const [k, x] of Object.entries(JETONS.color)) v(k, x);
  for (const [k, f] of Object.entries(JETONS.family)) for (const [r, x] of Object.entries(f)) v(r === 'solid' ? k : `${k}-${r}`, x);
  for (const [k, x] of Object.entries(JETONS.pastel)) v(`pastel-${k}`, x);
  for (const [k, x] of Object.entries(JETONS['pastel-text'])) v(`on-${k}`, x);
  const { ink, stripe, angle, pitch, line } = JETONS.over;
  v('over', `repeating-linear-gradient(${angle}deg, ${ink} 0 ${line}px, ${stripe} ${line}px ${pitch}px)`);
  v('glow', JETONS.glow);
  for (const [k, [px, graisse, haut, serre]] of Object.entries(JETONS.text)) { v(`t-${k}`, `${graisse} ${rem(px)}/${haut} var(--font)`); v(`t-${k}-tracking`, serre); }
  v('font', "'Manrope', -apple-system, system-ui, sans-serif");
  for (const [k, x] of Object.entries(JETONS.radius)) v(`radius-${k}`, `${x}px`);
  for (const [k, x] of Object.entries(JETONS.shadow)) v(k === 'veil' ? 'veil' : `shadow-${k}`, x);
  for (const [k, x] of Object.entries(JETONS.size)) v(`size-${k}`, `${x}px`);
  return `/* Produit par source/construire.mjs. Ne pas modifier à la main : les valeurs vivent dans source/kit.mjs et source/jetons.mjs. */\n:root {\n  color-scheme: light;\n${l.join('\n')}\n}\n`;
};
