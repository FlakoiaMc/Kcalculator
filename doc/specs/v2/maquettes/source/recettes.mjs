// Recettes : onglet, envies, recherche, filtres, fiche, contrôle low FODMAP, frigo.
import { a, barre, btn, carte, col, corps, css, dessin, div, ecran, el, icon, ing, macros, nb, onglets, pastille, photo, plat, rond, row, span, svg, titre, txt } from './kit.mjs';
import { pas, feuille, principal, segments, signe, voile } from './jour.mjs';

/* Les catégories, calculées à partir des ingrédients et des grammes de la recette. */
const CATEGORIES = { proteine: ['Protéiné', 'rose'], medit: ['Méditerranéen', 'sky'], fodmap: ['Low FODMAP', 'sage'], leger: ['Léger', 'butter'], vege: ['Végétarien', 'lav'], fibres: ['Riche en fibres', 'lav'], saison: ['De saison', 'peach'] };
/** Une catégorie. Sur une tuile pastel, elle est blanche. */
const cat = (t, key, blanc) => {
  const [label, tone] = CATEGORIES[key];
  return span({ display: 'inline-flex', alignItems: 'center', height: 25, padding: '0 9px', borderRadius: 13, background: blanc ? t.card : t[tone].tile, color: t[tone].deep, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }, label);
};
const chiffres = (t, kcal, min, size = 15, color = t.ink2) =>
  row({ gap: 8 }, row({ gap: 3, alignItems: 'baseline' }, txt(size, 800, t.ink, kcal), txt(size - 2, 700, t.ink, 'kcal')), row({ gap: 3, color, fontSize: size - 2, fontWeight: 600 }, icon('clock', 15), `${min} min`));

/* Valeurs par portion, calculées avec Ciqual. */
export const R = {
  saumon: { key: 'saumon-quinoa', nom: "Saumon à l'aneth, quinoa, brocoli", kcal: 623, p: 39, min: 25, tags: ['fodmap', 'proteine', 'medit'], tone: 'peach', href: 'Recette.dc.html' },
  oeufs: { key: 'oeufs-epinards', nom: 'Œufs brouillés aux épinards', kcal: 329, p: 25, min: 10, tags: ['fodmap', 'saison', 'vege'], tone: 'lav' },
  kale: { key: 'poulet-kale', nom: 'Poulet sauté au chou kale', kcal: 331, p: 43, min: 20, tags: ['fodmap', 'proteine', 'saison'], tone: 'sky' },
  carottes: { key: 'carottes', nom: 'Carottes rôties, feta, persil', kcal: 310, p: 9, min: 40, tags: ['fodmap', 'saison', 'vege'], tone: 'sage' },
  veloute: { key: 'veloute', nom: 'Velouté de butternut', kcal: 211, p: 4, min: 35, tags: ['leger', 'vege'], tone: 'butter' },
  shakshuka: { key: 'shakshuka', nom: 'Shakshuka à la feta', kcal: 380, p: 21, min: 25, tags: ['medit', 'vege'], tone: 'rose' },
  curry: { key: 'curry', nom: 'Curry de pois chiches', kcal: 585, p: 16, min: 30, tags: ['fibres', 'vege'], tone: 'butter' },
  tomate: { key: 'soupe-tomate', nom: 'Soupe de tomate', kcal: 202, p: 3, min: 25, tags: ['leger', 'vege'], tone: 'peach' },
  bol: { key: 'bol-poulet', nom: 'Bol poulet, œuf, chou rouge', kcal: 554, p: 49, min: 20, tags: ['proteine'], tone: 'sky' },
  sesame: { key: 'poulet-sesame', nom: 'Poulet au sésame, riz', kcal: 512, p: 41, min: 30, tags: ['proteine'], tone: 'sage' },
  fruits: { key: 'oranges-kiwis', nom: 'Oranges, kiwis, poires', kcal: 151, p: 2, min: 10, tags: ['leger', 'saison'], tone: 'peach' },
};

/** La grande carte d'une suggestion : l'assiette déborde, les calories et les catégories restent lisibles. */
const suggestion = (t, r, w = 214) =>
  a(r.href ?? 'Recette.dc.html', { position: 'relative', flex: 'none', width: w, height: 262, borderRadius: 30, background: t[r.tone].tile, overflow: 'hidden' },
    plat(r.key, 172, r.nom, { position: 'absolute', right: -22, top: -26 }),
    col({ position: 'absolute', left: 14, right: 12, bottom: 14, gap: 7 },
      txt(16.5, 800, t.ink, r.nom, { lineHeight: 1.18 }), chiffres(t, r.kcal, r.min, 15, t[r.tone].deep),
      row({ gap: 5, flexWrap: 'wrap' }, r.tags.slice(0, 2).map((x) => cat(t, x, true)))));
/** Un résultat de recherche. */
const resultat = (t, r, h = 150) =>
  a(r.href ?? 'Recette.dc.html', { display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 },
    div({ height: h, borderRadius: 26, background: t[r.tone].tile, display: 'grid', placeItems: 'center' }, plat(r.key, h - 22, r.nom)),
    txt(15, 800, t.ink, r.nom, { marginTop: 3, lineHeight: 1.2 }), chiffres(t, r.kcal, r.min, 14.5),
    row({ gap: 4, flexWrap: 'wrap' }, r.tags.slice(0, 2).map((x) => cat(t, x))));

const recherche = (t, compte) =>
  row({ gap: 10 },
    a('Recherche.dc.html', { flex: 1, height: 50, borderRadius: 25, background: t.fill, color: t.ink2, display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', fontSize: 16, fontWeight: 600 }, icon('search', 21), 'Plat, ingrédient, envie'),
    a('Filtres.dc.html', { position: 'relative', width: 50, height: 50, borderRadius: 25, background: compte ? t.ink : t.fill, color: compte ? t.bg : t.ink, display: 'grid', placeItems: 'center' }, icon('settings', 22), span({ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }, 'Filtres'),
      compte && span({ position: 'absolute', top: -4, right: -4, minWidth: 21, height: 21, borderRadius: 11, background: t.accent, color: t.onAccent, fontSize: 12, fontWeight: 800, display: 'grid', placeItems: 'center' }, compte)));
const lien = (t, text, href = 'Recherche.dc.html') => a(href, { fontSize: 14, fontWeight: 700, color: t.ink2, padding: '10px 0' }, text);

/* ------------------------------------------------------------------ L'onglet */
const SAISON = [['kiwi', 'Kiwi'], ['poireau', 'Poireau'], ['butternut', 'Courge'], ['epinards', 'Épinard'], ['carottes', 'Carotte'], ['poire', 'Poire']];
export const recettes = (t) =>
  ecran(t,
    corps({ gap: 12 },
      row({ justifyContent: 'space-between', height: 44 }, txt(28, 800, t.ink, 'Recettes'), rond(t, 'star', 'Mes recettes')),
      recherche(t),
      a('Frigo.dc.html', { position: 'relative', display: 'block', height: 104, borderRadius: 30, background: t.lav.tile, overflow: 'hidden' },
        photo('frigo', { position: 'absolute', right: 0, top: 0, width: 150, height: 104, objectPosition: '50% 56%' }, 'Frigo ouvert'),
        div({ position: 'absolute', right: 0, top: 0, width: 150, height: 104, background: `linear-gradient(to right, ${t.lav.tile}, ${t.lav.tile}00 62%)` }),
        col({ position: 'absolute', left: 18, top: 0, bottom: 0, justifyContent: 'center', gap: 2 }, txt(19, 800, t.ink, 'Scanner mon frigo'), txt(13.5, 600, t.lav.deep, 'Cuisiner avec ce que tu as', { maxWidth: 190 })),
        div({ position: 'absolute', right: 14, top: 28, width: 48, height: 48, borderRadius: 24, background: t.accent, color: t.onAccent, display: 'grid', placeItems: 'center', boxShadow: '0 6px 16px rgba(56,34,14,.3)' }, icon('camera', 24))),
      col({ gap: 10, marginTop: 4 },
        titre(t, 'De saison en décembre', lien(t, 'Tout voir')),
        row({ gap: 9, marginRight: -16, overflow: 'hidden', marginTop: -6 }, SAISON.map(([k, nom]) => col({ alignItems: 'center', gap: 5, flex: 'none', width: 60 }, div({ width: 60, height: 60, borderRadius: 30, background: t.card, boxShadow: t.shadow, display: 'grid', placeItems: 'center' }, ing(k, 42, '')), txt(12.5, 700, t.ink, nom)))),
        row({ gap: 10, marginRight: -16, overflow: 'hidden', alignItems: 'stretch', marginTop: 2 }, suggestion(t, R.veloute), suggestion(t, R.carottes))),
      titre(t, 'Selon ton envie', lien(t, 'Tout voir', 'Recettes-envies.dc.html'))),
    onglets(t, 'Recettes'));

/* ------------------------------------------------------------------ Les envies */
const ENVIES = [['Protéiné', 'poulet-kale', 'rose'], ['Méditerranéen', 'assiette-legumes', 'sky'], ['Low FODMAP', 'saumon-quinoa', 'sage'], ['Léger', 'soupe-tomate', 'butter'], ['15 min au plus', 'oeufs-epinards', 'peach'], ['Végétarien', 'curry', 'lav'], ['Poisson', 'poke', 'sky'], ['Dessert', 'framboises', 'butter']];
export const envies = (t) =>
  ecran(t,
    corps({ gap: 12 },
      recherche(t),
      titre(t, 'Selon ton envie'),
      div({ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 9 },
        ENVIES.map(([nom, key, tone]) => a('Recherche.dc.html', { position: 'relative', height: 84, borderRadius: 26, background: t[tone].tile, overflow: 'hidden' },
          plat(key, 80, '', { position: 'absolute', right: -12, bottom: -24 }), txt(15, 800, t.ink, nom, { position: 'absolute', left: 14, top: 11 })))),
      titre(t, 'Protéiné', lien(t, 'Tout voir')),
      row({ gap: 10, marginRight: -16, overflow: 'hidden', alignItems: 'stretch', marginTop: -6 }, suggestion(t, R.kale), suggestion(t, R.sesame))),
    onglets(t, 'Recettes'));

/* ------------------------------------------------------------------ Recherche */
const actif = (t, text) => btn(`Retirer le filtre ${text}`, { display: 'flex', alignItems: 'center', gap: 5, height: 44, padding: '0 11px 0 16px', borderRadius: 22, background: t.ink, color: t.bg, fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }, text, icon('close', 16, null, 2.2));
export const rechercher = (t) =>
  ecran(t,
    corps({ gap: 12 },
      recherche(t, 2),
      row({ gap: 7 }, actif(t, 'Low FODMAP'), actif(t, '40 min au plus')),
      row({ justifyContent: 'space-between' }, txt(19, 800, t.ink, '12 recettes'), row({ gap: 4, fontSize: 14, fontWeight: 700, color: t.ink2 }, 'Par calories', icon('down', 15, null, 2.4))),
      div({ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '18px 12px' }, resultat(t, R.carottes), resultat(t, R.oeufs), resultat(t, R.kale), resultat(t, R.saumon))),
    onglets(t, 'Recettes'));

/* ------------------------------------------------------------------ Filtres */
const choix = (t, text, on, tone) => btn(text, { height: 44, padding: '0 15px', borderRadius: 22, background: on ? t[tone].tile : t.fill, color: on ? t[tone].deep : t.ink, boxShadow: on ? `inset 0 0 0 2px ${t[tone].mid}` : undefined, fontSize: 14.5, fontWeight: 700, whiteSpace: 'nowrap' }, text);
const bascule = (t, label, on) => btn(label, { position: 'relative', flex: 'none', width: 54, height: 44, display: 'grid', placeItems: 'center' }, div({ width: 52, height: 32, borderRadius: 16, background: on ? t.sage.mid : t.empty, position: 'relative' }, div({ position: 'absolute', top: 3, left: on ? 23 : 3, width: 26, height: 26, borderRadius: 13, background: '#FFFFFF', boxShadow: '0 2px 5px rgba(30,18,8,.25)' })));
const barree = (t, key, nom) => col({ alignItems: 'center', gap: 4, minWidth: 58 }, div({ position: 'relative', width: 50, height: 50, borderRadius: 25, background: t.card, display: 'grid', placeItems: 'center' }, ing(key, 34, ''), svg(50, 50, `<path d="M9 41 41 9" stroke="${t.rose.deep}" stroke-width="3" stroke-linecap="round"></path>`).replace('display: block', 'display: block; position: absolute; left: 0; top: 0')), txt(12, 700, t.ink, nom));
export const filtres = (t) =>
  ecran(t, ...voile(t, corps({ gap: 12 }, row({ height: 44 }, txt(28, 800, t.ink, 'Recettes')), recherche(t))),
    feuille(t, 60, principal(t, 'Recherche.dc.html', 'Voir 12 recettes'),
      col({ gap: 15, padding: '10px 16px 0' },
        row({ justifyContent: 'space-between', height: 44 }, txt(23, 800, t.ink, 'Filtres'), btn('Tout effacer', { height: 44, fontSize: 14.5, fontWeight: 700, color: t.ink2 }, 'Tout effacer')),
        col({ gap: 10, padding: '6px 8px 14px 16px', borderRadius: 28, background: t.sage.tile },
          row({ justifyContent: 'space-between' }, txt(18, 800, t.ink, 'Low FODMAP strict'), bascule(t, 'Low FODMAP strict', true)),
          row({ gap: 6, marginTop: -4 }, barree(t, 'oignon', 'Oignon'), barree(t, 'ail', 'Ail'), barree(t, 'echalotes', 'Échalote'), barree(t, 'poireau', 'Poireau'), a('LowFODMAP.dc.html', { width: 58, height: 50, borderRadius: 25, background: t.card, display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 800, marginBottom: 20 }, 'Liste')),
          txt(13.5, 600, t.sage.deep, 'Même en petite quantité. Un ingrédient inconnu suffit à écarter la recette.', { maxWidth: 310 })),
        col({ gap: 9 }, txt(16, 800, t.ink, 'Catégories'), row({ gap: 7, flexWrap: 'wrap' }, choix(t, 'Protéiné', 0, 'rose'), choix(t, 'Méditerranéen', 0, 'sky'), choix(t, 'Léger', 0, 'butter'), choix(t, 'Végétarien', 0, 'lav'), choix(t, 'Poisson', 0, 'sky'), choix(t, 'Riche en fibres', 0, 'lav'))),
        col({ gap: 9 }, txt(16, 800, t.ink, 'Temps'), segments(t, ['15 min', '25 min', '40 min', 'Peu importe'], '40 min')),
        col({ gap: 2 },
          row({ justifyContent: 'space-between' }, col({}, txt(16, 800, t.ink, 'Tient dans ce qu\'il me reste'), txt(13.5, 600, t.ink2, '920 kcal au plus par portion')), bascule(t, 'Tient dans ce qu\'il me reste', true)),
          row({ justifyContent: 'space-between' }, txt(16, 800, t.ink, 'De saison'), bascule(t, 'De saison', false)),
          row({ justifyContent: 'space-between' }, txt(16, 800, t.ink, 'Faisable avec mon frigo'), bascule(t, 'Faisable avec mon frigo', false))))));

/* ------------------------------------------------------------------ Fiche d'une recette */
/* Les poids à cuisiner, crus, pour les portions choisies ; les valeurs de la fiche, elles, sont pour une part. */
const INGR = [['saumon', 'Saumon', '300 g'], ['quinoa', 'Quinoa', '125 g'], ['brocoli', 'Brocoli', '140 g']];
const pour = (t) => row({ height: 48, marginRight: -8 }, txt(15, 800, t.ink, 'Pour 2 portions', { flex: 1 }), pas(t, 'minus', 'Une portion de moins'), pas(t, 'plus', 'Une portion de plus'));
export const recette = (t) =>
  ecran(t,
    div({ position: 'absolute', left: 0, right: 0, top: 0, height: 400, background: t.peach.tile }),
    div({ position: 'absolute', left: 47, top: 34 }, plat('saumon-quinoa', 296, "Saumon à l'aneth sur du quinoa, avec du brocoli")),
    row({ position: 'absolute', left: 16, right: 16, top: 50, justifyContent: 'space-between' }, rond(t, 'back', 'Retour', {}, 'Recherche.dc.html'), rond(t, 'star', 'Garder la recette')),
    div({ position: 'absolute', left: 0, right: 0, top: 306, bottom: 0, borderRadius: '34px 34px 0 0', background: t.bg, padding: '20px 16px 0', boxSizing: 'border-box' },
      col({ gap: 12 },
        col({ gap: 7 },
          txt(25, 800, t.ink, "Saumon à l'aneth, quinoa, brocoli"),
          row({ gap: 14, color: t.ink2, fontSize: 14, fontWeight: 600 }, row({ gap: 4 }, icon('clock', 17), '25 min'), row({ gap: 4 }, icon('people', 17), '2 portions'), row({ gap: 4 }, icon('link', 17), 'TheMealDB'))),
        row({ gap: 6 }, a('LowFODMAP.dc.html', { display: 'flex', alignItems: 'center', gap: 4, height: 32, padding: '0 8px 0 11px', borderRadius: 16, background: t.sage.tile, color: t.sage.deep, fontSize: 13, fontWeight: 700 }, 'Low FODMAP', icon('next', 13, null, 2.6)), pastille(t.rose.tile, t.rose.deep, 'Protéiné', { height: 32, borderRadius: 16 }), pastille(t.sky.tile, t.sky.deep, 'Méditerranéen', { height: 32, borderRadius: 16 })),
        row({ gap: 7, alignItems: 'stretch' }, [['623', 'kcal', t.fill, t.ink], ['39 g', 'Protéines', t.rose.tile, t.rose.deep], ['44 g', 'Glucides', t.sage.tile, t.sage.deep], ['30 g', 'Lipides', t.noisette.tile, t.noisette.deep]].map(([v, l, bg, c]) => col({ flex: 1, alignItems: 'center', padding: '10px 2px', borderRadius: 20, background: bg }, txt(19, 800, t.ink, v), txt(12, 700, c, l)))),
        segments(t, ['Ingrédients', 'Étapes'], 'Ingrédients'),
        carte(t, { padding: '2px 14px' }, pour(t), INGR.map(([k, nom, q]) => row({ gap: 12, height: 50, borderTop: `1px solid ${t.line}`, boxSizing: 'border-box' }, ing(k, 38, ''), txt(15, 700, t.ink, nom, { flex: 1 }), txt(15, 700, t.ink2, q)))))),
    col({ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '22px 16px 26px', gap: 8, boxSizing: 'border-box', background: `linear-gradient(to top, ${t.bg} 80%, ${t.bg}00)` },
      row({ gap: 10 }, principal(t, 'Accueil-journal.dc.html', 'Ajouter au soir')),
      txt(13.5, 600, t.ink2, `Il te restera ${span({ color: t.ink, fontWeight: 800 }, '297 kcal')}`, { textAlign: 'center' })));

/** La même fiche quand la recette ne passe pas telle quelle : ce qui se retire, ce qui se remplace. Valeurs refaites avec Ciqual. */
const ADAPTEE = [['ail', 'Ail', '', 'retiré'], ['oignon', 'Oignon nouveau', 'Ciboulette', '20 g'], [null, 'Miel', "Sirop d'érable", '30 g'], ['poulet', 'Poulet', '310 g'], ['riz', 'Riz blanc', '130 g']];
export const recetteAdaptee = (t) =>
  ecran(t,
    div({ position: 'absolute', left: 0, right: 0, top: 0, height: 330, background: t.sage.tile }),
    div({ position: 'absolute', left: 75, top: 30 }, plat('poulet-sesame', 240, 'Poulet au sésame et riz')),
    row({ position: 'absolute', left: 16, right: 16, top: 50, justifyContent: 'space-between' }, rond(t, 'back', 'Retour', {}, 'Recherche.dc.html'), rond(t, 'star', 'Garder la recette')),
    div({ position: 'absolute', left: 0, right: 0, top: 244, bottom: 0, borderRadius: '34px 34px 0 0', background: t.bg, padding: '20px 16px 0', boxSizing: 'border-box' },
      col({ gap: 12 },
        col({ gap: 7 },
          txt(25, 800, t.ink, 'Poulet au sésame, riz'),
          row({ gap: 14, color: t.ink2, fontSize: 14, fontWeight: 600 }, row({ gap: 4 }, icon('clock', 17), '30 min'), row({ gap: 4 }, icon('people', 17), '2 portions'), row({ gap: 4 }, icon('link', 17), 'TheMealDB'))),
        row({ justifyContent: 'space-between', gap: 10, padding: '10px 10px 10px 16px', borderRadius: 26, background: t.sage.tile },
          a('LowFODMAP.dc.html', { flex: 1 }, txt(16, 800, t.ink, 'Version low FODMAP'), txt(13.5, 600, t.sage.deep, '3 changements')), bascule(t, 'Version low FODMAP', true)),
        row({ gap: 7, alignItems: 'stretch' }, [['529', 'kcal', t.fill, t.ink], ['43 g', 'Protéines', t.rose.tile, t.rose.deep], ['61 g', 'Glucides', t.sage.tile, t.sage.deep], ['11 g', 'Lipides', t.noisette.tile, t.noisette.deep]].map(([v, l, bg, c]) => col({ flex: 1, alignItems: 'center', padding: '10px 2px', borderRadius: 20, background: bg }, txt(19, 800, t.ink, v), txt(12, 700, c, l)))),
        segments(t, ['Ingrédients', 'Étapes'], 'Ingrédients'),
        carte(t, { padding: '2px 14px' }, ADAPTEE.map(([cle, nom, apres, q], i) => {
          const change = q !== undefined;
          return row({ gap: 12, height: 52, borderTop: i ? `1px solid ${t.line}` : undefined, boxSizing: 'border-box' },
            div({ width: 38, display: 'grid', placeItems: 'center', opacity: change ? 0.45 : 1 }, cle ? ing(cle, 38, '') : dessin('🍯', 27)),
            col({ flex: 1 }, change ? el('s', { style: { fontSize: 13, fontWeight: 600, color: t.ink2 } }, nom) : '', txt(15, 700, t.ink, change ? apres || 'Rien à la place' : nom)),
            change ? pastille(t.sage.tile, t.sage.deep, apres ? q : 'retiré') : txt(14, 700, t.ink2, apres));
        })))),
    col({ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '22px 16px 26px', gap: 8, boxSizing: 'border-box', background: `linear-gradient(to top, ${t.bg} 80%, ${t.bg}00)` },
      row({ gap: 10 }, principal(t, 'Accueil-journal.dc.html', 'Ajouter au soir')),
      txt(13.5, 600, t.ink2, `Il te restera ${span({ color: t.ink, fontWeight: 800 }, '391 kcal')}`, { textAlign: 'center' })));

/* ------------------------------------------------------------------ Le contrôle low FODMAP */
const OK = [['saumon', 'Saumon'], ['quinoa', 'Quinoa'], ['brocoli', 'Brocoli'], ['huile', "Huile d'olive"], ['amandes', 'Amandes'], ['citron', 'Citron'], ['aneth', 'Aneth']];
export const lowFodmap = (t) =>
  ecran(t, ...voile(t, div({ position: 'absolute', left: 0, right: 0, top: 0, height: 400, background: t.peach.tile }, div({ position: 'absolute', left: 47, top: 34 }, plat('saumon-quinoa', 296, '')))),
    feuille(t, 104, null,
      col({ gap: 13, padding: '8px 16px 0' },
        row({ justifyContent: 'space-between' }, txt(25, 800, t.ink, 'Low FODMAP'), rond(t, 'close', 'Fermer', {}, 'Recette.dc.html')),
        col({ gap: 9, padding: 16, borderRadius: 28, background: t.sage.tile },
          row({ gap: 6, alignItems: 'baseline' }, txt(36, 800, t.ink, '7 sur 7', { letterSpacing: '-0.045em' })),
          barre(7, 7, t.sage.mid, t.card, 13, 5),
          txt(14, 600, t.sage.deep, 'ingrédients connus comme pauvres en FODMAP')),
        row({ flexWrap: 'wrap', gap: 7 }, OK.map(([k, nom]) => row({ gap: 6, height: 42, padding: '0 13px 0 6px', borderRadius: 21, background: t.card, boxShadow: t.shadow, fontSize: 14, fontWeight: 700 }, ing(k, 30, ''), nom, icon('check', 16, t.sage.vif, 2.8)))),
        col({ gap: 10, marginTop: 4 },
          row({ justifyContent: 'space-between', height: 34 }, txt(18, 800, t.ink, 'Toujours écartés'), btn('Modifier la liste', { height: 44, fontSize: 14, fontWeight: 700, color: t.ink2 }, 'Modifier')),
          div({ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px 4px', padding: '14px 8px', borderRadius: 28, background: t.rose.tile, justifyItems: 'center' }, [['oignon', 'Oignon'], ['ail', 'Ail'], ['echalotes', 'Échalote'], ['poireau', 'Poireau'], ['pates', 'Blé'], ['lait', 'Lait'], ['pomme', 'Pomme'], ['champignon', 'Champignon']].map(([k, n]) => barree(t, k, n))),
          txt(13.5, 600, t.ink2, 'Même en petite quantité. Cette liste est générale : ta tolérance se règle avec un médecin ou un diététicien.')))));

/* ------------------------------------------------------------------ Le frigo */
const TRACES = {
  poivrons: [[15, 36], [20, 27], [30, 25], [48, 22], [62, 25], [74, 34], [84, 47], [94, 38], [98, 30], [72, 17], [74, 11], [98, 22], [102, 10], [109, 14], [122, 11], [142, 14], [156, 27], [172, 42], [196, 50], [214, 68], [221, 79], [190, 83], [150, 85], [110, 88], [84, 90], [60, 88], [40, 78], [26, 64], [23, 48]],
  chou: [[183, -8], [189, 18], [200, 42], [212, 62], [224, 79], [256, 78], [290, 74], [320, 71], [331, 62], [317, 42], [315, 24], [322, 6], [330, -8]],
  epinards: [[42, 282], [66, 268], [82, 270], [97, 255], [120, 262], [138, 272], [150, 290], [160, 306], [150, 326], [152, 342], [138, 362], [136, 384], [142, 410], [118, 432], [98, 418], [60, 434], [34, 430], [8, 414], [4, 398], [18, 384], [22, 372], [2, 362], [28, 336], [12, 316], [40, 305]],
  orange: Array.from({ length: 12 }, (_, i) => [Math.round(238 + 50 * Math.cos((i * Math.PI) / 6)), Math.round(569 + 49 * Math.sin((i * Math.PI) / 6))]),
};
const etiquette = (t, { x, y, r, tone, key, nom, kcal }) =>
  div({ position: 'absolute', left: x, top: y, width: 104, padding: '9px 11px 11px', boxSizing: 'border-box', borderRadius: 22, background: t[tone].tile, color: t.ink, transform: `rotate(${r}deg)`, boxShadow: '0 10px 24px rgba(20,14,8,.28)' },
    ing(key, 38, ''), txt(14.5, 700, t.ink, nom, { marginTop: 4 }), row({ gap: 3, alignItems: 'baseline' }, txt(22, 800, t.ink, kcal), txt(13, 800, t.ink, 'kcal')), txt(11.5, 700, t[tone].deep, 'pour 100 g'));
const reperage = (x, y, nom) => row({ position: 'absolute', left: x, top: y, gap: 6, height: 30, padding: '0 11px 0 7px', borderRadius: 15, background: 'rgba(255,255,255,.94)', color: '#26222E', fontSize: 13, fontWeight: 700, boxShadow: '0 4px 12px rgba(20,14,8,.22)' }, div({ width: 9, height: 9, borderRadius: 5, background: '#26222E' }), nom);
const FRIGO = [['epinards', 'Épinards', 33], ['chou-rouge', 'Chou rouge', 26], ['poivron', 'Poivrons', 34], ['tomates', 'Tomates', 18], ['salade', 'Laitue', 15], ['orange', 'Oranges', 42], ['citron', 'Citrons', 24], ['pomme', 'Pomme', 54], ['oeuf', 'Œufs', 140]];
/** Claude rend une boîte par aliment, pas un contour : un cadre arrondi suit ses quatre bords. */
const cadre = (pts) => {
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  const [x, y] = [Math.max(6, Math.min(...xs)), Math.max(6, Math.min(...ys))];
  const [w, h] = [Math.min(384, Math.max(...xs)) - x, Math.min(654, Math.max(...ys)) - y];
  return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="30" fill="rgba(255,255,255,.08)" stroke="#FFFFFF" stroke-width="3.2"></rect>`;
};
export const frigo = (t) =>
  ecran(t,
    photo('frigo', { position: 'absolute', left: 0, top: 0, width: 390, height: 660 }, 'Ton frigo ouvert'),
    div({ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
      svg(390, 660, Object.values(TRACES).map(cadre).join(''))),
    etiquette(t, { x: 30, y: 116, r: -6, tone: 'rose', key: 'poivron', nom: 'Poivrons', kcal: 34 }),
    etiquette(t, { x: 214, y: 104, r: 5, tone: 'lav', key: 'chou-rouge', nom: 'Chou rouge', kcal: 26 }),
    etiquette(t, { x: 20, y: 448, r: 4, tone: 'sage', key: 'epinards', nom: 'Épinards', kcal: 33 }),
    etiquette(t, { x: 274, y: 476, r: 6, tone: 'peach', key: 'orange', nom: 'Oranges', kcal: 42 }),
    reperage(196, 330, 'Laitue'), reperage(296, 14, 'Tomate'),
    row({ position: 'absolute', left: 16, right: 16, top: 50, justifyContent: 'space-between' }, rond(t, 'close', 'Fermer', {}, 'Recettes.dc.html'), rond(t, 'plus', 'Ajouter une photo')),
    div({ position: 'absolute', left: 0, right: 0, bottom: 0, height: 226, borderRadius: '34px 34px 0 0', background: t.bg, boxShadow: '0 -14px 36px rgba(20,14,8,.22)', padding: '18px 16px 0', boxSizing: 'border-box' },
      col({ gap: 14 },
        row({ justifyContent: 'space-between' }, txt(22, 800, t.ink, '9 aliments reconnus'), a('Frigo-contenu.dc.html', { fontSize: 14.5, fontWeight: 700, color: t.ink2, padding: '8px 0' }, 'Corriger')),
        row({ gap: 0 }, FRIGO.map(([k], i) => div({ width: 48, height: 48, borderRadius: 24, background: t.card, boxShadow: `0 0 0 3px ${t.bg}, ${t.shadow}`, display: 'grid', placeItems: 'center', marginLeft: i ? -9 : 0, flex: 'none' }, ing(k, 33, '')))),
        row({}, principal(t, 'Frigo-recettes.dc.html', 'Voir les recettes possibles')))));

const PLACARD = ['Huile d\'olive', 'Riz', 'Pâtes', 'Quinoa', 'Pois chiches', 'Oignon', 'Ail', 'Lait de coco', 'Cumin', 'Curry', 'Farine', 'Moutarde'];
export const frigoContenu = (t) =>
  ecran(t,
    corps({ gap: 12 },
      row({ gap: 12, height: 44 }, rond(t, 'back', 'Retour', {}, 'Frigo.dc.html'), txt(24, 800, t.ink, 'Dans mon frigo', { flex: 1 }), rond(t, 'camera', 'Reprendre une photo')),
      div({ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 },
        FRIGO.map(([k, nom, kcal], i) => col({ position: 'relative', alignItems: 'center', height: 116, padding: '12px 4px 8px', boxSizing: 'border-box', borderRadius: 26, background: t[['sage', 'lav', 'rose', 'peach', 'butter', 'sky'][i % 6]].tile }, ing(k, 52, ''), txt(14, 700, t.ink, nom, { marginTop: 5 }), txt(12.5, 700, t.ink, `${kcal} kcal`), btn(`Retirer ${nom}`, { position: 'absolute', right: -2, top: -2, width: 44, height: 44, display: 'grid', placeItems: 'center', color: t.ink2 }, icon('close', 15, null, 2.2))))),
      row({ justifyContent: 'space-between' }, txt(13, 600, t.ink2, 'Calories pour 100 g'), btn('Ajouter un aliment', { height: 44, display: 'flex', alignItems: 'center', gap: 5, fontSize: 14.5, fontWeight: 800 }, icon('plus', 18, null, 2.4), 'Ajouter un aliment')),
      carte(t, { padding: '14px 14px 16px', borderRadius: 28, display: 'flex', flexDirection: 'column', gap: 10 },
        row({ justifyContent: 'space-between' }, col({ gap: 1 }, txt(18, 800, t.ink, 'Toujours dans mes placards'), txt(13.5, 600, t.ink2, 'Jamais comptés comme manquants'))),
        row({ gap: 6, flexWrap: 'wrap' }, PLACARD.map((x) => span({ display: 'inline-flex', alignItems: 'center', height: 32, padding: '0 12px', borderRadius: 16, background: t.fill, fontSize: 13.5, fontWeight: 700 }, x)), span({ display: 'inline-flex', alignItems: 'center', height: 32, padding: '0 10px', borderRadius: 16, boxShadow: `inset 0 0 0 2px ${t.line}` }, icon('plus', 16, null, 2.4))))),
    row({ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '18px 16px 28px', boxSizing: 'border-box', background: `linear-gradient(to top, ${t.bg} 76%, ${t.bg}00)` }, principal(t, 'Frigo-recettes.dc.html', 'Voir les recettes possibles')));

const jeton = (t, k, tone, manque) => div({ width: 29, height: 29, borderRadius: 15, background: manque ? 'transparent' : t[tone].tile, border: manque ? `2px dashed ${t.ink2}` : undefined, boxSizing: 'border-box', display: 'grid', placeItems: 'center', flex: 'none' }, ing(k, 22, '', manque ? { opacity: 0.45 } : {}));
const faisable = (t, r, { ont, placard, manque = [] }) =>
  a('Recette.dc.html', { display: 'flex', gap: 12, padding: 7, borderRadius: 28, background: t.card, boxShadow: t.shadow, boxSizing: 'border-box' },
    div({ width: 104, minHeight: 116, borderRadius: 22, background: t[r.tone].tile, display: 'grid', placeItems: 'center', flex: 'none' }, plat(r.key, 90, r.nom)),
    col({ flex: 1, minWidth: 0, gap: 6, justifyContent: 'center', paddingRight: 6 },
      txt(15.5, 800, t.ink, r.nom, { lineHeight: 1.2 }), chiffres(t, r.kcal, r.min, 14.5),
      row({ gap: 4 }, r.tags.slice(0, 2).map((x) => cat(t, x))),
      row({ gap: 4 }, ont.map((k) => jeton(t, k, 'sage')), manque.map(([k]) => jeton(t, k, 'rose', true)), txt(12.5, 700, manque.length ? t.ink : t.ink2, manque.length ? `Manque : ${manque.map((m) => m[1]).join(', ')}` : placard, { marginLeft: 3, whiteSpace: 'nowrap' }))));
export const frigoRecettes = (t) =>
  ecran(t,
    corps({ gap: 11 },
      row({ gap: 12, height: 44 }, rond(t, 'back', 'Retour', {}, 'Frigo.dc.html'), txt(24, 800, t.ink, 'Avec mon frigo', { flex: 1 }), rond(t, 'settings', 'Filtres', {}, 'Filtres.dc.html')),
      titre(t, 'Tout est là', txt(14, 700, t.ink2, 'placards compris')),
      faisable(t, R.oeufs, { ont: ['oeuf', 'epinards', 'salade'], placard: '+ placard' }),
      faisable(t, R.tomate, { ont: ['tomates'], placard: '+ oignon, huile du placard' }),
      faisable(t, R.curry, { ont: ['epinards', 'tomates'], placard: '+ 5 du placard' }),
      titre(t, 'Il manque 1 ou 2 choses'),
      faisable(t, R.bol, { ont: ['oeuf', 'chou-rouge', 'tomates'], manque: [['poulet', 'poulet']] })),
    onglets(t, 'Recettes'));
