// Analyse : le style de la semaine, d'où viennent les protéines, les repères et les pistes. Puis la palette.
import { a, barre, btn, carte, col, corps, dessin, div, ecran, icon, ing, onglets, plat, rond, row, span, txt } from './kit.mjs';
import { bandeau, segments, signe, ton } from './jour.mjs';

/* Parts des protéines de la période, en %. Elles se calculent avec les groupes d'aliments de Ciqual. */
const SOURCES = [['Végétal', 30, 'sage', 'pois-chiches'], ['Poisson', 26, 'sky', 'saumon'], ['Volaille', 17, 'noisette', 'poulet'], ['Laitages', 12, 'lav', 'fromage'], ['Œufs', 11, 'butter', 'oeuf'], ['Viande rouge', 4, 'rose', 'boeuf']];

const curseur = (t, gauche, droite, ici, avant, phrase) =>
  col({ gap: 6 },
    row({ gap: 10 }, txt(14, 800, t.ink, gauche, { width: 58 }),
    div({ position: 'relative', height: 22, flex: 1 },
      div({ position: 'absolute', left: 0, right: 0, top: 6, height: 10, borderRadius: 5, background: `linear-gradient(to right, ${t.sage.tile}, ${t.butter.tile}, ${t.noisette.tile})` }),
      div({ position: 'absolute', left: `calc(${avant}% - 7px)`, top: 4, width: 14, height: 14, borderRadius: 7, background: t.card, boxShadow: `inset 0 0 0 2.5px ${t.ink2}`, opacity: 0.55 }),
      div({ position: 'absolute', left: `calc(${ici}% - 11px)`, top: 0, width: 22, height: 22, borderRadius: 11, background: t.ink, boxShadow: `0 0 0 4px ${t.card}` })), txt(14, 800, t.ink, droite, { width: 50, textAlign: 'right' })),
    txt(13, 600, t.ink2, phrase, { textAlign: 'center' }));

export const analyse = (t) =>
  ecran(t,
    corps({ gap: 10 },
      row({ gap: 8, height: 44 }, txt(28, 800, t.ink, 'Analyse', { flex: 1 }), rond(t, 'scale', 'Peser'), segments(t, ['Assiette', 'Corps'], 'Assiette')),
      div({ position: 'relative', height: 208, borderRadius: 32, background: t.sage.tile, overflow: 'hidden' },
        plat('assiette-legumes', 198, 'Assiette de légumes, pois chiches et avocat', { position: 'absolute', right: -60, top: -46 }),
        col({ position: 'absolute', left: 16, top: 12, gap: 6, width: 220, alignItems: 'flex-start' },
          btn('Choisir la période', { height: 44, display: 'flex', alignItems: 'center' }, row({ gap: 5, height: 34, padding: '0 11px 0 14px', borderRadius: 17, background: t.card, fontSize: 14, fontWeight: 700 }, '18 au 24 décembre', icon('down', 14, null, 2.5))),
          div({ paddingLeft: 2 }, txt(25, 800, t.ink, 'Méditerranéen,', { lineHeight: 1.08 }), txt(25, 800, t.ink, 'côté poisson', { lineHeight: 1.08 }))),
        a('Analyse-reperes.dc.html', { position: 'absolute', left: 18, right: 18, bottom: 16, display: 'flex', flexDirection: 'column', gap: 8 },
          row({ justifyContent: 'space-between' }, txt(16, 800, t.ink, '7 repères sur 9'), row({ gap: 3, fontSize: 13.5, fontWeight: 700, color: t.sage.deep }, 'Voir les repères', icon('next', 13, null, 2.6))),
          barre(9, 7, t.sage.mid, 'rgba(255,255,255,.75)', 14, 5))),
      carte(t, { padding: '14px 16px 15px', borderRadius: 28, display: 'flex', flexDirection: 'column', gap: 11 },
        txt(17.5, 800, t.ink, "D'où viennent tes protéines"),
        row({ gap: 3, alignItems: 'stretch', height: 46 }, SOURCES.map(([, v, tone, img], i) => div({ flexGrow: v, flexBasis: 0, borderRadius: i === 0 ? '18px 6px 6px 18px' : i === 5 ? '6px 14px 14px 6px' : 6, background: t[tone].tile, display: 'grid', placeItems: 'center', overflow: 'hidden' }, v > 8 && ing(img, 33, '')))),
        div({ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '7px 12px' }, SOURCES.map(([nom, v, tone]) => row({ gap: 6 }, div({ width: 10, height: 10, borderRadius: 4, background: t[tone].mid, flex: 'none' }), txt(14.5, 800, t.ink, `${v}\u00a0%`, { width: 38, whiteSpace: 'nowrap' }), txt(13.5, 600, t.ink2, nom, { whiteSpace: 'nowrap' }))))),
      carte(t, { padding: '14px 18px 15px', borderRadius: 28, display: 'flex', flexDirection: 'column', gap: 12 },
        curseur(t, 'Poisson', 'Viande', 45, 66, 'Poisson 3 fois, viande 3 fois'),
        curseur(t, 'Végétal', 'Animal', 70, 84, '30 % de protéines végétales, 8 de plus'),
        curseur(t, 'Léger', 'Riche', 40, 55, '1,3 kcal par gramme, 1 872 par jour'))),
    onglets(t, 'Analyse'));

/* Neuf repères, comptés sur la période. Sans jugement : ce qui est, et le repère. */
const REPERES = [
  ['huile', "Huile d'olive", '62 % des graisses', 1], ['epinards', 'Légumes', '3,2 par jour', 1], ['quinoa', 'Céréales complètes', '1,1 par jour', 1], ['saumon', 'Poisson', '3 fois', 1], ['amandes', 'Fruits à coque', '4 poignées', 1], ['boeuf', 'Viande rouge', '180 g', 1], ['jambon', 'Charcuterie', '40 g', 1], ['kiwi', 'Fruits', '1,6 par jour, repère 2', 0], ['pois-chiches', 'Légumes secs', '1 fois, repère 2', 0],
];
export const reperes = (t) =>
  ecran(t,
    corps({ gap: 11 },
      row({ gap: 12, height: 44 }, rond(t, 'back', 'Retour', {}, 'Analyse.dc.html'), txt(24, 800, t.ink, 'Repères de la semaine', { flex: 1 })),
      col({ gap: 8, padding: 14, borderRadius: 30, background: t.butter.tile },
        txt(19, 800, t.ink, 'Deux pistes pour la suite'),
        [['curry', 'Légumes secs : + 1 repas', 'Curry de pois chiches, 585 kcal'], ['oranges-kiwis', 'Fruits : + 1 par jour', 'Oranges, kiwis, poires, 151 kcal']].map(([k, x, y]) =>
          a('Recette.dc.html', { display: 'flex', alignItems: 'center', gap: 12, padding: 7, borderRadius: 24, background: t.card }, plat(k, 58, ''), col({ flex: 1, gap: 1 }, txt(15, 800, t.ink, x, { lineHeight: 1.2 }), txt(13.5, 600, t.ink2, y)), icon('next', 17, t.ink2, 2.3)))),
      carte(t, { padding: '2px 14px', borderRadius: 28 },
        REPERES.map(([k, nom, v, ok], i) => row({ gap: 12, height: 43, borderTop: i ? `1px solid ${t.line}` : undefined, boxSizing: 'border-box' }, k === 'jambon' ? div({ width: 32, display: 'grid', placeItems: 'center', flex: 'none' }, dessin('🥓', 23)) : ing(k, 32, ''), txt(15, 700, t.ink, nom, { flex: 1 }), txt(13.5, 700, t.ink2, v), div({ width: 24, height: 24, borderRadius: 12, background: ok ? t.sage.vif : 'transparent', border: ok ? undefined : `2px dashed ${t.ink2}`, boxSizing: 'border-box', color: '#FFFFFF', display: 'grid', placeItems: 'center', flex: 'none' }, ok ? icon('check', 15, null, 3.2) : ''))))),
    onglets(t, 'Analyse'));

/* ------------------------------------------------------------------ Palette et composants */
export const palette = (t) => {
  const familles = [['Matin', 'butter'], ['Midi', 'sky'], ['Soir', 'lav'], ['Protéines', 'rose'], ['Glucides', 'sage'], ['Lipides', 'noisette']];
  const nuance = (hex, nom, ink) => col({ flex: 1, height: 74, padding: 11, boxSizing: 'border-box', background: hex, color: ink, justifyContent: 'flex-end' }, txt(12.5, 800, ink, nom), txt(12, 600, ink, hex));
  return div({ width: 860, height: 844, boxSizing: 'border-box', padding: 36, background: `${t.glow}, ${t.bg}`, color: t.ink, fontFamily: "'Manrope', -apple-system, 'Segoe UI', sans-serif", fontVariantNumeric: 'tabular-nums' },
    row({ gap: 36, alignItems: 'stretch', height: '100%' },
      col({ flex: 1.25, gap: 12 },
        txt(30, 800, t.ink, 'Palette'),
        familles.map(([nom, k]) => col({ gap: 6 }, txt(14, 700, t.ink, nom), row({ borderRadius: 22, overflow: 'hidden' }, nuance(t[k].tile, 'Tuile', t[k].deep), nuance(t[k].mid, 'Jauge', '#26222E'), nuance(t[k].deep, 'Texte', '#FFFFFF')))) ,
        row({ borderRadius: 22, overflow: 'hidden', marginTop: 4 }, nuance(t.bg, 'Fond', t.ink), nuance(t.fill, 'Champ', t.ink), nuance(t.accent, 'Bouton', t.onAccent), nuance(t.ink, 'Encre', '#FFFFFF'))),
      col({ flex: 1, gap: 18 },
        txt(30, 800, t.ink, 'Texte et photos'),
        col({ gap: 2 }, txt(68, 800, t.ink, '1 961', { letterSpacing: '-0.05em', lineHeight: 1 }), txt(15, 600, t.ink2, 'Manrope 800, chiffres de largeur fixe')),
        col({ gap: 4 }, txt(28, 800, t.ink, "Aujourd'hui"), txt(19, 800, t.ink, 'De saison en décembre'), txt(15, 700, t.ink, 'Œufs brouillés aux épinards'), txt(13, 600, t.ink2, '205 kcal pour 100 g')),
        row({ gap: 12, alignItems: 'flex-start' }, [[plat('saumon-quinoa', 84, ''), 'peach', 'Plat vu du dessus, détouré en rond'], [ing('avocat', 72, ''), 'sage', 'Aliment détouré, chargé puis gardé'], [span({ fontSize: 44, lineHeight: 1 }, '🥣'), 'butter', 'Sans photo : le dessin actuel']].map(([img, tone, x]) => col({ flex: 1, gap: 8 }, div({ height: 104, borderRadius: 26, background: t[tone].tile, display: 'grid', placeItems: 'center' }, img), txt(13, 600, t.ink2, x)))),
        row({ gap: 8 }, ['Matin', 'Midi', 'Soir'].map((n) => row({ flex: 1, justifyContent: 'center', gap: 7, height: 46, borderRadius: 23, background: ton(t, n).tile, color: ton(t, n).deep, fontSize: 15, fontWeight: 800 }, signe(n, 20), n))),
        div({ height: 54, borderRadius: 27, background: t.accent, color: t.onAccent, display: 'grid', placeItems: 'center', fontSize: 17, fontWeight: 800 }, 'Ajouter au soir'),
        carte(t, { padding: 16 }, bandeau(t)))));
};
