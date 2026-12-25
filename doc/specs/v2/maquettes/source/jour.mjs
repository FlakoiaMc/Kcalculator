// Le jour : accueil, journal en trois sections, ajout, moussaka, repas, jauges.
import { a, anneau, bande, blocs, btn, carte, col, corps, css, dessin, div, ecran, el, filet, HACHURES, hachures, icon, ing, macros, nb, onglets, pastille, plat, produit, rond, row, span, svg, tuileMacro, txt } from './kit.mjs';

/* Les trois sections du jour, chacune sa couleur et son signe. */
const soleil = 'M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M18.2 5.8l-1.4 1.4M7.2 16.8l-1.4 1.4';
const SIGNES = {
  Matin: '<path d="M3.6 18.4h16.8M6.8 18.4a5.2 5.2 0 0 1 10.4 0M12 6.4v2.6M5 10.6l1.8 1.8M19 10.6l-1.8 1.8"></path>',
  Midi: `<circle cx="12" cy="12" r="4"></circle><path d="${soleil}"></path>`,
  Soir: '<path d="M19.4 14.4A7.8 7.8 0 1 1 9.6 4.6a6.2 6.2 0 0 0 9.8 9.8Z"></path>',
};
export const signe = (nom, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: block; flex: none">${SIGNES[nom]}</svg>`;
export const ton = (t, nom) => ({ Matin: t.butter, Midi: t.sky, Soir: t.lav })[nom];

const JOURS = [['L', 21, 0.95, 'sage'], ['M', 22, 1, 'sage'], ['M', 23, 1, 'trop'], ['J', 24, 0.97, 'sage'], ['V', 25, 0.53, 'auj'], ['S', 26, 0], ['D', 27, 0]];
const semaine = (t) =>
  row({ justifyContent: 'space-between' },
    JOURS.map(([l, n, r, c]) => {
      const auj = c === 'auj';
      const tone = auj ? t.ink2 : c === 'trop' ? t.ink : c ? t[c].mid : t.line;
      return col({ alignItems: 'center', gap: 5, width: 46, padding: '8px 0 7px', borderRadius: 18, boxSizing: 'border-box', background: auj ? t.card : 'transparent', boxShadow: auj ? t.shadow : undefined },
        txt(12, 700, auj ? t.ink : t.ink2, l),
        div({ position: 'relative', width: 32, height: 32, display: 'grid', placeItems: 'center' },
          `<svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true" style="position: absolute; left: 0; top: 0"><circle cx="16" cy="16" r="14" stroke="${r ? t.empty : 'none'}" stroke-width="2.8"></circle><circle cx="16" cy="16" r="14" stroke="${r ? tone : 'none'}" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="${c === 'trop' ? '3.2 5.6' : `${(87.96 * r).toFixed(1)} 88`}" transform="rotate(-90 16 16)"></circle></svg>`,
          span({ position: 'relative', fontSize: 13, fontWeight: 800, color: r ? t.ink : t.ink2 }, n)));
    }));

/** Les blocs du jour : le mangé prend la couleur de sa section, ce qui reste est vide, ce qui dépasse est hachuré. */
const partage = (t, { matin, midi, soir, budget }, n = 20) => {
  const mange = matin + midi + soir;
  const par = Math.max(budget, mange) / n;
  const [a, b, c] = [matin, matin + midi, mange].map((x) => Math.round(x / par));
  const limite = mange > budget ? Math.min(Math.round(budget / par), n - 1) : n;
  return (i) => (i >= limite ? 'trop' : i < a ? BLOC.Matin : i < b ? BLOC.Midi : i < c ? BLOC.Soir : 'vide');
};
/** Plus soutenues que les tuiles : un bloc plein se distingue d'un bloc vide au premier regard. */
export const BLOC = { Matin: '#EFCB6B', Midi: '#94C3DB', Soir: '#918FCD' };
const JOUR = { matin: 314, midi: 727, soir: 0, budget: 1961 };
const NOTE = { ...JOUR, soir: 343 };
const TROP = { ...JOUR, soir: 1040 };

/** La jauge du jour. */
export const jauge = (t, jour = JOUR) => {
  const mange = jour.matin + jour.midi + jour.soir;
  const reste = jour.budget - mange;
  return div({ position: 'relative', width: 326, height: 194 },
    svg(326, 194, (reste < 0 ? HACHURES : '') + blocs({ cx: 163, cy: 153, ro: 150, ri: 113, n: 20, color: partage(t, jour), vide: t.vide, trait: t.trait }), reste < 0 ? `${-reste} kilocalories de trop` : `Il reste ${reste} kilocalories sur ${jour.budget}`),
    col({ position: 'absolute', left: 0, right: 0, top: reste < 0 ? 54 : 64, alignItems: 'center' },
      txt(68, 800, t.ink, nb(Math.abs(reste)), { letterSpacing: '-0.05em', lineHeight: 1 }),
      reste < 0 ? div({ marginTop: 4, padding: '3px 12px 4px', borderRadius: 13, background: t.ink, color: '#FFFFFF', fontSize: 14, fontWeight: 700 }, 'kcal de trop') : txt(15, 600, t.ink2, 'kcal restantes', { marginTop: 2 })),
    row({ position: 'absolute', left: 0, right: 0, bottom: 0, justifyContent: 'center' }, pastille(t.fill, t.ink, `${nb(jour.budget)} − ${nb(mange)}`, { height: 32, borderRadius: 16, padding: '0 14px', fontSize: 14 })));
};
const legende = (t, jour = JOUR) => {
  const reste = jour.budget - jour.matin - jour.midi - jour.soir;
  const puce = (style) => div({ width: 11, height: 11, borderRadius: 4, boxSizing: 'border-box', flex: 'none', ...style });
  return row({ justifyContent: 'center', gap: jour.soir ? 11 : 16, fontSize: jour.soir ? 12.5 : 13, fontWeight: 600, color: t.ink2, whiteSpace: 'nowrap' },
    ['Matin', 'Midi', 'Soir'].map((nom) => { const v = jour[nom.toLowerCase()]; return v ? row({ gap: 5 }, puce({ background: BLOC[nom] }), nom, span({ color: t.ink, fontWeight: 800 }, nb(v))) : ''; }),
    row({ gap: 5 }, puce(reste < 0 ? { background: hachures } : { background: t.vide, border: `1.7px solid ${t.trait}` }), reste < 0 ? 'Trop' : 'Reste', span({ color: t.ink, fontWeight: 800 }, nb(Math.abs(reste)))));
};

const enTete = (t) =>
  row({ justifyContent: 'space-between', height: 44 },
    row({ gap: 6 }, txt(28, 800, t.ink, "Aujourd'hui"), icon('down', 20, t.ink2, 2.2)),
    btn('Actions du jour', { width: 44, height: 44, marginRight: -8, display: 'grid', placeItems: 'center' }, icon('more', 22)));

/* ------------------------------------------------------------------ Le journal */
const vignette = (tone, inner, size = 84) => div({ position: 'relative', flex: 'none', width: size, height: size, borderRadius: 18, background: tone, display: 'grid', placeItems: 'center', overflow: 'hidden' }, inner);
const REPAS = {
  yaourt: { nom: 'Yaourt grec, granola, framboises', heure: '08:05', kcal: 314, m: [17, 35, 10], img: () => plat('yaourt', 74, 'Bol de yaourt, granola et framboises') },
  bol: { nom: 'Bol poulet, œuf, chou rouge', heure: '12:40', kcal: 554, m: [49, 46, 18], img: () => plat('bol-poulet', 74, 'Bol de poulet, œuf et légumes') },
  pomme: { nom: 'Pomme, amandes', heure: '16:10', kcal: 173, m: [3, 19, 8], img: () => div({ position: 'relative', width: 74, height: 66 }, ing('pomme', 52, 'Pomme', { position: 'absolute', left: 0, top: 2 }), ing('amandes', 38, 'Amandes', { position: 'absolute', right: -2, bottom: -2 })) },
  moussaka: { nom: 'Moussaka', heure: '19:30', kcal: 343, m: [23, 15, 20], img: () => plat('moussaka', 74, 'Moussaka') },
  burrito: { nom: 'Bol façon burrito, tortillas', heure: '20:10', kcal: 1040, m: [58, 112, 36], img: () => plat('burrito', 74, 'Bol façon burrito') },
};
const entree = (t, tone, { nom, heure, kcal, m, img }) =>
  a('Repas.dc.html', { display: 'flex', gap: 12, padding: 6, borderRadius: 24, background: t.card, boxSizing: 'border-box' },
    vignette(t[tone].tile, img()),
    col({ flex: 1, minWidth: 0, justifyContent: 'center', gap: 5, paddingRight: 8 },
      row({ alignItems: 'flex-start', gap: 8 }, txt(15, 700, t.ink, nom, { flex: 1 }), txt(12, 600, t.ink2, heure, { paddingTop: 2 })),
      row({ gap: 10, flexWrap: 'wrap' }, txt(16.5, 800, t.ink, `${nb(kcal)} kcal`), macros(t, ...m, 12.5))));
const section = (t, nom, total, ...entrees) => {
  const tone = ton(t, nom);
  return col({ gap: 5, padding: 6, borderRadius: 30, background: tone.tile },
    row({ height: 44, paddingLeft: 10 },
      span({ color: tone.deep, marginRight: 9 }, signe(nom, 23)),
      txt(18, 800, t.ink, nom, { flex: 1 }),
      txt(15, 700, tone.deep, total),
      total ? btn(`Plus : ${nom}`, { width: 44, height: 44, marginRight: -4, display: 'grid', placeItems: 'center' }, icon('more', 20)) : '',
      a('Ajouter.dc.html', { width: 44, height: 44, display: 'grid', placeItems: 'center' }, div({ width: 34, height: 34, borderRadius: 17, background: t.card, display: 'grid', placeItems: 'center' }, icon('plus', 20, null, 2.3)), span({ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }, `Ajouter au ${nom.toLowerCase()}`))),
    ...entrees);
};
const soirVide = (t) =>
  col({ gap: 8, padding: 12, borderRadius: 24, border: `2px dashed ${t.lav.mid}`, boxSizing: 'border-box' },
    txt(15, 700, t.ink, 'Rien noté'),
    row({ gap: 8 },
      a('Ajouter.dc.html', { flex: 1, height: 44, borderRadius: 22, background: t.accent, color: t.onAccent, display: 'grid', placeItems: 'center', fontSize: 15, fontWeight: 800 }, 'Ajouter'),
      a('Recherche.dc.html', { flex: 1.5, height: 44, borderRadius: 22, background: t.card, display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 700 }, 'Recettes sous 920 kcal')));
/** Les deux pages de la V1 : macros, puis fibres, sucres, sel et score. */
const points = (t, page = 1) => btn(page === 1 ? 'Page suivante : Fibres, sucres et sel' : 'Page suivante : Calories et macros', { alignSelf: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, width: 72, height: 44, margin: '-14px 0 -16px' }, [1, 2].map((n) => div({ width: n === page ? 20 : 7, height: 7, borderRadius: 4, background: n === page ? t.ink : t.trait })));

/** L'accueil. */
export const accueil = (t, jour = JOUR, trois) =>
  ecran(t,
    corps({ gap: 10 },
      enTete(t), semaine(t),
      carte(t, { padding: '18px 16px 16px', marginTop: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }, a('Accueil-journal.dc.html', {}, jauge(t, jour)), legende(t, jour)),
      row({ gap: 10, alignItems: 'stretch' },
        (trois ?? [['123 g', 'restantes', 0.36], ['36 g', 'restants', 0.74], ['36 g', 'restants', 0.5]]).map(([v, sous, r], i) =>
          tuileMacro(t, [t.rose, t.sage, t.noisette][i], ['protein', 'carbs', 'fat'][i], v, ['Protéines', 'Glucides', 'Lipides'][i], sous, r))),
      points(t),
      section(t, 'Matin', '314 kcal', entree(t, 'rose', REPAS.yaourt))),
    onglets(t, 'Accueil'));
/** La seconde page de l'accueil, comme dans la V1 : le score du jour, puis fibres, sucres et sel face à leur repère. */
export const accueilReperes = (t) =>
  ecran(t,
    corps({ gap: 10 },
      enTete(t), semaine(t),
      carte(t, { padding: '18px 16px 16px', marginTop: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 },
        div({ position: 'relative', width: 326, height: 194 },
          svg(326, 194, blocs({ cx: 163, cy: 153, ro: 150, ri: 113, n: 20, color: (i) => (i < 8 ? t.repere.mid : 'vide'), vide: t.vide, trait: t.trait }), 'Score du jour : 41 sur 100'),
          col({ position: 'absolute', left: 0, right: 0, top: 64, alignItems: 'center' },
            txt(68, 800, t.ink, '41', { letterSpacing: '-0.05em', lineHeight: 1 }), txt(15, 600, t.ink2, 'sur 100, à cet instant', { marginTop: 2 })),
          row({ position: 'absolute', left: 0, right: 0, bottom: 0, justifyContent: 'center' }, pastille(t.fill, t.ink, 'Score du jour', { height: 32, borderRadius: 16, padding: '0 14px', fontSize: 14 }))),
        txt(13, 600, t.ink2, 'Calories : 1\u00a0041 kcal sur 1\u00a0961')),
      row({ gap: 10, alignItems: 'stretch' },
        [['16 g', 'Fibres', 'viser 30 g', 16 / 30, 'fiber'], ['38 g', 'Sucres', '100 g au plus', 0.38, 'sugars'], ['0,9 g', 'Sel', '5 g au plus', 0.9 / 5, 'salt']].map(([v, nom, sous, r, ic]) => tuileMacro(t, t.repere, ic, v, nom, sous, r))),
      points(t, 2),
      section(t, 'Matin', '314 kcal', entree(t, 'rose', REPAS.yaourt))),
    onglets(t, 'Accueil'));
/** Au-delà du budget : des hachures sombres et « de trop », sur la jauge comme sur l'anneau d'une macro. */
export const accueilDepasse = (t) => accueil(t, TROP, [['65 g', 'restantes', 0.66], ['75 g', 'de trop', 211 / 136], ['0 g', 'restants', 1]]);

/** Le bandeau réduit, en haut dès qu'on défile : les calories, puis les trois macros. */
export const bandeau = (t, jour = JOUR, trois = [['Protéines', '123 g', 0.36], ['Glucides', '36 g', 0.74], ['Lipides', '36 g', 0.5]]) => {
  const reste = jour.budget - jour.matin - jour.midi - jour.soir;
  return col({ gap: 9 },
    a('Main.dc.html', { display: 'flex', flexDirection: 'column', gap: 8 },
      row({ justifyContent: 'space-between', alignItems: 'baseline' },
        txt(17, 800, t.ink, reste < 0 ? "Aujourd'hui" : "Aujourd'hui, il te reste"),
        txt(15, 700, t.ink, `${span({ fontSize: 21, fontWeight: 800, letterSpacing: '-0.035em' }, nb(Math.abs(reste)))} kcal${reste < 0 ? ' de trop' : ''}`)),
      bande(t, 20, partage(t, jour), 13)),
    row({ gap: 12 }, trois.map(([nom, v, r], i) => {
      const tone = [t.rose, t.sage, t.noisette][i];
      return col({ flex: 1, minWidth: 0, gap: 4 },
        row({ gap: 4, justifyContent: 'space-between' }, txt(12.5, 600, t.ink2, nom), txt(14, 800, t.ink, v, { whiteSpace: 'nowrap' })), filet(t, r, tone));
    })));
};
const ecranJournal = (t, haut, ...sections) =>
  ecran(t,
    corps({ top: 156, gap: 9 }, ...sections),
    div({ position: 'absolute', left: 0, right: 0, top: 0, padding: '50px 16px 13px', boxSizing: 'border-box', background: t.bg, borderRadius: '0 0 26px 26px', boxShadow: '0 8px 22px rgba(74,52,30,.10)' }, haut),
    onglets(t, 'Accueil'));
export const journal = (t) =>
  ecranJournal(t, bandeau(t),
    section(t, 'Matin', '314 kcal', entree(t, 'rose', REPAS.yaourt)),
    section(t, 'Midi', '727 kcal', entree(t, 'peach', REPAS.bol), entree(t, 'sage', REPAS.pomme)),
    section(t, 'Soir', '', soirVide(t)));
/** Une fois la moussaka notée : une ligne et son total ; ses aliments s'ouvrent au toucher. */
export const journalPlein = (t) =>
  ecranJournal(t, bandeau(t, NOTE, [['Protéines', '100 g', 92 / 192], ['Glucides', '21 g', 115 / 136], ['Lipides', '16 g', 56 / 72]]),
    section(t, 'Matin', '314 kcal', entree(t, 'rose', REPAS.yaourt)),
    section(t, 'Midi', '727 kcal', entree(t, 'peach', REPAS.bol), entree(t, 'sage', REPAS.pomme)),
    section(t, 'Soir', '343 kcal', entree(t, 'butter', REPAS.moussaka)));
export const journalDepasse = (t) =>
  ecranJournal(t, bandeau(t, TROP, [['Protéines', '65 g', 127 / 192], ['Glucides', '+ 75 g', 211 / 136], ['Lipides', '0 g', 1]]),
    section(t, 'Matin', '314 kcal', entree(t, 'rose', REPAS.yaourt)),
    section(t, 'Midi', '727 kcal', entree(t, 'peach', REPAS.bol), entree(t, 'sage', REPAS.pomme)),
    section(t, 'Soir', `${nb(1040)} kcal`, entree(t, 'butter', REPAS.burrito)));

/* ------------------------------------------------------------------ Ajouter */
export const choixSection = (t, actif) =>
  row({ gap: 6, padding: 5, borderRadius: 28, background: t.fill },
    ['Matin', 'Midi', 'Soir'].map((nom) => {
      const on = nom === actif;
      const tone = ton(t, nom);
      return btn(`Ajouter à : ${nom}`, { flex: 1, height: 46, borderRadius: 23, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, fontSize: 15, fontWeight: 800, background: on ? tone.tile : 'transparent', color: on ? tone.deep : t.ink2 }, signe(nom, 20), nom);
    }));
export const feuille = (t, top, pied, ...c) =>
  div({ position: 'absolute', left: 0, right: 0, top, bottom: 0, borderRadius: '32px 32px 0 0', background: t.bg, overflow: 'hidden', boxShadow: '0 -14px 40px rgba(30,18,8,.22)' },
    div({ width: 40, height: 5, borderRadius: 3, background: t.line, margin: '9px auto 0' }),
    ...c,
    pied && row({ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '12px 16px 28px', gap: 10, boxSizing: 'border-box', background: t.bg, borderTop: `1px solid ${t.line}` }, pied));
export const voile = (t, page) => [page, div({ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, background: 'rgba(38,26,18,.42)' })];
export const principal = (t, href, text, more = {}) => {
  const style = { flex: 1, height: 54, borderRadius: 27, background: t.accent, color: t.onAccent, display: 'grid', placeItems: 'center', fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em', ...more };
  return href ? a(href, style, text) : btn(text, style, text);
};
const champ = (t, id, value, vide) =>
  el('label', { for: id, style: { display: 'flex', alignItems: 'center', gap: 10, height: 50, padding: '0 6px 0 16px', borderRadius: 25, background: t.fill, color: value ? t.ink : t.ink2, boxSizing: 'border-box' } },
    icon('search', 21),
    `<input id="${id}" type="text" value="${value}" placeholder="${vide}" style="${css({ flex: 1, minWidth: 0, height: 44, border: '0', background: 'transparent', font: 'inherit', fontSize: 16, fontWeight: value ? 700 : 600, color: t.ink, outline: 'none' })}">`,
    value && btn('Effacer', { width: 44, height: 44, display: 'grid', placeItems: 'center', color: t.ink2 }, icon('close', 19)));
const facon = (t, bg, ic, label, flex, more = {}) =>
  btn(label, { flex, height: 68, borderRadius: 22, background: bg, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, fontSize: 13, fontWeight: 700, ...more },
    div({ width: 34, height: 34, borderRadius: 17, background: t.card, color: t.ink, display: 'grid', placeItems: 'center' }, icon(ic, 19)), label);
const ligneAliment = (t, tone, img, nom, kcal, detail, per) =>
  row({ gap: 12, padding: '7px 6px 7px 8px', borderRadius: 22, background: t.card, boxShadow: t.shadow },
    div({ width: 54, height: 54, borderRadius: 17, background: t[tone].tile, display: 'grid', placeItems: 'center', flex: 'none', overflow: 'hidden' }, img),
    col({ flex: 1, minWidth: 0, gap: 1 }, txt(15, 700, t.ink, nom), row({ gap: 6 }, txt(14, 800, t.ink, `${kcal} kcal`), txt(13, 600, t.ink2, detail)), txt(12, 600, t.ink2, per)),
    btn(`Plus : ${nom}`, { width: 44, height: 44, margin: '0 -10px 0 -14px', display: 'grid', placeItems: 'center', color: t.ink2 }, icon('more', 19)),
    btn(`Ajouter ${nom}`, { width: 44, height: 44, display: 'grid', placeItems: 'center' }, div({ width: 36, height: 36, borderRadius: 18, background: t.fill, display: 'grid', placeItems: 'center' }, icon('plus', 20, null, 2.3))));
export const segments = (t, items, actif, hrefs = {}) =>
  row({ borderRadius: 22, background: t.fill },
    items.map((x) => {
      const on = x === actif;
      // 44 px sous le doigt, 36 à l'œil.
      const style = { flex: '1 1 auto', height: 44, boxSizing: 'border-box', borderRadius: 22, display: 'grid', placeItems: 'center', padding: 4, fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap', color: on ? t.ink : t.ink2, background: on ? `${t.card} content-box` : 'transparent' };
      return hrefs[x] ? a(hrefs[x], style, span({ padding: '0 9px' }, x)) : btn(x, style, span({ padding: '0 9px' }, x));
    }));

export const ajouter = (t) =>
  ecran(t, ...voile(t, corps({ gap: 10 }, enTete(t), semaine(t))),
    feuille(t, 60, [txt(15, 700, t.ink2, 'Rien dans ce repas', { flex: 1 }), principal(t, 'Accueil-journal.dc.html', 'Terminé', { flex: 'none', width: 132, height: 48, fontSize: 16 })],
      col({ gap: 10, padding: '12px 16px 0' },
        choixSection(t, 'Soir'),
        a('Ajouter-plat.dc.html', { display: 'flex', alignItems: 'center', gap: 10, height: 50, padding: '0 16px', borderRadius: 25, background: t.fill, color: t.ink2, fontSize: 16, fontWeight: 600, boxSizing: 'border-box' }, icon('search', 21), 'Aliment, plat ou recette'),
        col({ gap: 8 },
          row({ gap: 8 }, facon(t, t.peach.tile, 'camera', 'Photo du plat', 2.06), facon(t, t.lav.tile, 'barcode', 'Code-barres', 1)),
          row({ gap: 8 }, facon(t, t.butter.tile, 'label', 'Étiquette', 1), facon(t, t.sage.tile, 'gallery', 'Photothèque', 1), facon(t, t.rose.tile, 'edit', 'Décrire', 1))),
        row({ gap: 12, height: 46, padding: '0 6px' }, div({ width: 38, height: 38, borderRadius: 19, background: t.fill, display: 'grid', placeItems: 'center', flex: 'none' }, icon('copy', 19)), txt(15, 700, t.ink, "Copier d'hier", { flex: 1 }), txt(13.5, 600, t.ink2, '3 repas')),
        segments(t, ['Récents', 'Favoris', 'Recettes', 'Mes aliments'], 'Récents'),
        col({ gap: 8 },
          ligneAliment(t, 'sky', plat('bol-poulet', 48, ''), 'Bol poulet, œuf, chou rouge', 554, '9 aliments', 'Hier midi'),
          ligneAliment(t, 'peach', ing('saumon', 46, ''), 'Saumon cuit', 287, '140 g', '205 kcal pour 100 g'),
          ligneAliment(t, 'butter', dessin('🥣', 29), 'Granola maison', 180, '40 g', '450 kcal pour 100 g')))));

/* ------------------------------------------------------------------ Un plat ajouté : décomposé en aliments dès que c'est possible */
/** Un plat trouvé. `parts` : ses aliments détourés ; sans eux, il se compte au poids ou à la part. */
const platTrouve = (t, { img, tone, nom, kcal, part, parts, plus, source, href }) =>
  a(href, { display: 'flex', gap: 12, padding: 7, borderRadius: 28, background: t.card, boxShadow: t.shadow, boxSizing: 'border-box' },
    div({ width: 88, height: 88, borderRadius: 22, background: tone ? t[tone].tile : t.fill, display: 'grid', placeItems: 'center', flex: 'none', overflow: 'hidden' }, img),
    col({ flex: 1, minWidth: 0, justifyContent: 'center', gap: 5 },
      txt(16, 800, t.ink, nom, { lineHeight: 1.2 }),
      row({ gap: 7 }, txt(15, 800, t.ink, `${kcal} kcal`), txt(13, 600, t.ink2, part)),
      parts ? row({}, parts.map((k, i) => div({ width: 27, height: 27, borderRadius: 14, background: t.fill, display: 'grid', placeItems: 'center', marginLeft: i ? -6 : 0, boxShadow: `0 0 0 2px ${t.card}` }, ing(k, 20, ''))), txt(13, 700, t.ink2, plus, { marginLeft: 8 })) : txt(13, 600, t.ink2, source)),
    div({ alignSelf: 'center', width: 40, height: 40, borderRadius: 20, background: t.fill, color: t.ink, display: 'grid', placeItems: 'center', flex: 'none', marginRight: 5 }, icon('plus', 21, null, 2.4)));
export const ajouterPlat = (t) =>
  ecran(t, ...voile(t, corps({ gap: 10 }, enTete(t), semaine(t))),
    feuille(t, 60, [txt(15, 700, t.ink2, 'Rien dans ce repas', { flex: 1 }), principal(t, 'Accueil-journal.dc.html', 'Terminé', { flex: 'none', width: 132, height: 48, fontSize: 16 })],
      col({ gap: 10, padding: '12px 16px 0' },
        choixSection(t, 'Soir'),
        champ(t, 'chercher-plat', 'moussaka', ''),
        txt(17, 800, t.ink, 'Aliment par aliment', { marginTop: 4 }),
        platTrouve(t, { img: plat('moussaka', 78, 'Moussaka dans sa poêle'), tone: 'peach', nom: 'Moussaka', kcal: 343, part: '1 part, 300 g', parts: ['aubergine', 'boeuf-hache', 'pommes-de-terre', 'tomates'], plus: '8 aliments', href: 'Journal-soir.dc.html' }),
        platTrouve(t, { img: plat('moussaka-pdt', 78, 'Part de moussaka aux pommes de terre'), tone: 'sage', nom: 'Moussaka aux pommes de terre', kcal: 438, part: '1 part, 300 g', parts: ['pommes-de-terre', 'boeuf-hache', 'lait', 'oeuf'], plus: '13 aliments', href: 'Repas.dc.html' }),
        txt(17, 800, t.ink, 'Aliments et produits', { marginTop: 4 }),
        platTrouve(t, { img: produit('moussaka', { width: 66, height: 80, borderRadius: 10 }, 'Emballage'), nom: 'Moussaka au bœuf', kcal: 384, part: '1 part, 300 g', source: 'Fleury Michon', href: 'Tel-quel.dc.html' }),
        platTrouve(t, { img: dessin('🍆', 40), tone: 'lav', nom: 'Moussaka, préemballée', kcal: 147, part: '100 g', source: 'Table Ciqual', href: 'Tel-quel.dc.html' }))));

/* ------------------------------------------------------------------ Le repas ouvert : son total, puis ses aliments, tous réglables */
const COMPO = [['aubergine', 'Aubergine cuite', 72, 20], ['boeuf-hache', 'Bœuf haché, 15 %', 72, 172], ['pommes-de-terre', 'Pomme de terre', 57, 46], ['tomates', 'Tomate cuite', 51, 10], ['yaourt-nature', 'Yaourt à la grecque', 30, 31], ['oeuf', 'Œuf', 9, 13], ['fromage', 'Parmesan', 6, 25], ['huile', "Huile d'olive", 3, 27]];
export const pas = (t, signeNom, label, on = t.fill) => btn(label, { width: 44, height: 44, display: 'grid', placeItems: 'center' }, div({ width: 34, height: 34, borderRadius: 17, background: on, display: 'grid', placeItems: 'center' }, icon(signeNom, 18, null, 2.4)));
const ligneReglable = (t, [k, nom, g, kcal], i) =>
  row({ gap: 10, height: 54, borderTop: i ? `1px solid ${t.line}` : undefined, boxSizing: 'border-box' },
    ing(k, 40, ''), col({ flex: 1, minWidth: 0 }, txt(15, 700, t.ink, nom), txt(13, 600, t.ink2, `${kcal} kcal`)),
    row({}, pas(t, 'minus', `Moins : ${nom}`), txt(15.5, 800, t.ink, `${g} g`, { width: 42, textAlign: 'center' }), pas(t, 'plus', `Plus : ${nom}`)));
const pastilleSection = (t, nom) => row({ gap: 6, height: 36, padding: '0 14px 0 11px', borderRadius: 18, background: ton(t, nom).tile, color: ton(t, nom).deep, fontSize: 14.5, fontWeight: 800 }, signe(nom, 18), nom);
const part = (t, label, valeur) =>
  row({ justifyContent: 'space-between', padding: '4px 5px 4px 18px', borderRadius: 28, background: t.fill }, txt(16, 800, t.ink, label),
    row({ gap: 2 }, btn('Moins', { width: 46, height: 46, display: 'grid', placeItems: 'center' }, div({ width: 38, height: 38, borderRadius: 19, background: t.card, display: 'grid', placeItems: 'center' }, icon('minus', 19, null, 2.4))), txt(20, 800, t.ink, valeur, { width: 84, textAlign: 'center' }), btn('Plus', { width: 46, height: 46, display: 'grid', placeItems: 'center' }, div({ width: 38, height: 38, borderRadius: 19, background: t.card, display: 'grid', placeItems: 'center' }, icon('plus', 19, null, 2.4)))));
const petitesMacros = (t, p, g, l, r) =>
  row({ gap: 8 }, [['protein', p, 'Protéines', t.rose], ['carbs', g, 'Glucides', t.sage], ['fat', l, 'Lipides', t.noisette]].map(([n, v, label, tone], i) =>
    row({ flex: 1, gap: 8, padding: '9px 8px', borderRadius: 22, background: tone.tile }, anneau(r[i], n, tone, 38, 'rgba(255,255,255,.55)', '#FFFFFF'), col({}, txt(16.5, 800, t.ink, `${v} g`), txt(11.5, 700, t.ink, label)))));
const basRepas = (t) =>
  row({ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '22px 16px 26px', gap: 10, boxSizing: 'border-box', background: `linear-gradient(to top, ${t.bg} 74%, ${t.bg}00)` },
    btn('Noter à nouveau', { flex: 1.25, height: 54, borderRadius: 27, background: t.card, boxShadow: t.shadow, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 16, fontWeight: 800 }, icon('again', 20, null, 2.1), 'Noter à nouveau'),
    principal(t, 'Journal-soir.dc.html', 'Terminé'));
/** Le titre de la liste et son bouton : ajouter est à portée, sans prendre la place de « Terminé ». */
const titreAliments = (t, n, lien) => row({ justifyContent: 'space-between', height: 44 }, lien ? a('Repas-aliments.dc.html', { display: 'flex', alignItems: 'center', gap: 4 }, txt(18, 800, t.ink, n), icon('next', 16, t.ink2, 2.4)) : txt(18, 800, t.ink, n), a('Ajouter.dc.html', { display: 'flex', alignItems: 'center', gap: 5, height: 40, padding: '0 15px 0 11px', borderRadius: 20, background: t.peach.tile, color: t.peach.deep, fontSize: 14.5, fontWeight: 800 }, icon('plus', 18, null, 2.6), 'Ajouter un aliment'));
export const repas = (t) =>
  ecran(t,
    div({ position: 'absolute', left: 0, right: 0, top: 0, height: 360, background: t.peach.tile }),
    div({ position: 'absolute', left: 47, top: 26 }, plat('moussaka', 296, 'Moussaka dans sa poêle, une part retirée')),
    row({ position: 'absolute', left: 16, right: 16, top: 50, justifyContent: 'space-between' }, rond(t, 'back', 'Retour', {}, 'Journal-soir.dc.html'), rond(t, 'more', 'Actions')),
    div({ position: 'absolute', left: 0, right: 0, top: 296, bottom: 0, borderRadius: '34px 34px 0 0', background: t.bg, padding: '20px 16px 0', boxSizing: 'border-box' },
      col({ gap: 13 },
        row({ justifyContent: 'space-between', alignItems: 'flex-start' },
          col({ gap: 8, alignItems: 'flex-start' }, txt(28, 800, t.ink, 'Moussaka'), row({ gap: 7 }, pastilleSection(t, 'Soir'), pastille(t.fill, t.ink, '19:30', { height: 36, borderRadius: 18, fontSize: 14.5 }))),
          col({ alignItems: 'flex-end' }, txt(48, 800, t.ink, '343', { letterSpacing: '-0.05em', lineHeight: 0.95 }), txt(14, 700, t.ink2, 'kcal'))),
        petitesMacros(t, 23, 15, 20, [0.27, 0.17, 0.52]),
        part(t, 'Ma part', '300 g'),
        titreAliments(t, '8 aliments', true),
        carte(t, { padding: '0 4px 0 12px', marginTop: -7 }, COMPO.slice(0, 3).map((l, i) => ligneReglable(t, l, i))))),
    basRepas(t));
export const repasAliments = (t) =>
  ecran(t,
    corps({ top: 118, gap: 11 },
      segments(t, ['Dans ma part, 300 g', 'Pour 100 g'], 'Dans ma part, 300 g'),
      titreAliments(t, '8 aliments'),
      carte(t, { padding: '0 4px 0 12px', marginTop: -5 }, COMPO.map((l, i) => ligneReglable(t, l, i))),
      row({ gap: 12, height: 50, padding: '0 6px' }, div({ width: 38, height: 38, borderRadius: 19, background: t.fill, display: 'grid', placeItems: 'center', flex: 'none' }, icon('recipe', 20)), txt(15, 700, t.ink, 'Enregistrer comme recette', { flex: 1 }), icon('next', 16, t.ink2, 2.3))),
    row({ position: 'absolute', left: 0, right: 0, top: 0, padding: '50px 16px 12px', gap: 11, boxSizing: 'border-box', background: `linear-gradient(to bottom, ${t.bg} 84%, ${t.bg}00)` },
      rond(t, 'back', 'Retour', {}, 'Repas.dc.html'), plat('moussaka', 46, ''), txt(20, 800, t.ink, 'Moussaka', { flex: 1 }), row({ gap: 4, alignItems: 'baseline' }, txt(26, 800, t.ink, '343', { letterSpacing: '-0.045em' }), txt(14, 700, t.ink2, 'kcal'))),
    basRepas(t));
/** Pas de décomposition possible : un poids ou un nombre de parts. Un aliment de plus, et la ligne devient un groupe. */
export const telQuel = (t) =>
  ecran(t,
    div({ position: 'absolute', left: 0, right: 0, top: 0, height: 360, background: t.butter.tile }),
    div({ position: 'absolute', left: 109, top: 52, transform: 'rotate(-3deg)' }, produit('lasagnes', { width: 178, height: 230, borderRadius: 18, boxShadow: '0 20px 36px -8px rgba(56,34,14,.5)' }, 'Emballage des lasagnes à la bolognaise Fleury Michon')),
    row({ position: 'absolute', left: 16, right: 16, top: 50, justifyContent: 'space-between' }, rond(t, 'back', 'Retour', {}, 'Ajouter-plat.dc.html'), rond(t, 'more', 'Actions')),
    div({ position: 'absolute', left: 0, right: 0, top: 306, bottom: 0, borderRadius: '34px 34px 0 0', background: t.bg, padding: '20px 16px 0', boxSizing: 'border-box' },
      col({ gap: 13 },
        row({ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
          col({ gap: 8, alignItems: 'flex-start', flex: 1 }, txt(25, 800, t.ink, 'Lasagnes à la bolognaise'), row({ gap: 7 }, pastilleSection(t, 'Soir'), pastille(t.fill, t.ink, 'Fleury Michon', { height: 36, borderRadius: 18, fontSize: 14 }))),
          col({ alignItems: 'flex-end' }, txt(48, 800, t.ink, '399', { letterSpacing: '-0.05em', lineHeight: 0.95 }), txt(14, 700, t.ink2, 'kcal'))),
        petitesMacros(t, 20, 33, 20, [0.2, 0.33, 0.45]),
        segments(t, ['Parts', 'Grammes'], 'Parts'),
        part(t, 'Ma part', '1'),
        txt(14, 600, t.ink2, '1 part = 300 g, 133 kcal pour 100 g', { textAlign: 'center' }),
        a('Ajouter.dc.html', { display: 'flex', alignItems: 'center', gap: 12, padding: '11px 12px', borderRadius: 26, border: `2px dashed ${t.trait}`, boxSizing: 'border-box' },
          row({}, ['salade', 'tomates', 'fromage'].map((k, i) => div({ width: 40, height: 40, borderRadius: 20, background: t.card, boxShadow: `0 0 0 2px ${t.bg}`, display: 'grid', placeItems: 'center', marginLeft: i ? -10 : 0 }, ing(k, 29, '')))),
          col({ flex: 1 }, txt(15, 800, t.ink, 'Avec une salade ?'), txt(13, 600, t.ink2, 'Ajoute-la : la ligne devient un groupe')), icon('next', 17, t.ink2, 2.3)))),
    basRepas(t));

/* ------------------------------------------------------------------ La jauge et ses états */
const planche = (t, h, ...c) => div({ width: 390, height: h, boxSizing: 'border-box', padding: 16, background: `${t.glow}, ${t.bg}`, color: t.ink, fontFamily: "'Manrope', -apple-system, 'Segoe UI', sans-serif", fontVariantNumeric: 'tabular-nums' }, ...c);
const cadre = (t, ...c) => carte(t, { height: '100%', padding: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14 }, ...c);
const etat = (jour) => (t) => planche(t, 330, cadre(t, jauge(t, jour), legende(t, jour)));
export const jaugeReste = etat(JOUR);
export const jaugeSoir = etat(NOTE);
export const jaugeTrop = etat(TROP);
