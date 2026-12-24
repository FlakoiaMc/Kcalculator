// Portage JavaScript de recherche.py (la référence). Aucune dépendance.
// Vérification : node recherche.mjs cas_recherche.json
// aliment = { libelle, groupe: "01".."11", sous_groupe?: "tubercules" | "legumineuses" | "oeufs" }
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const liste = (t) => new Set(t.trim().split(/\s+/));
const VIDES = liste('de du des d la le les l au aux a en et ou un une par ex etc');
const NEUTRES = liste(`cru crue crus crues cuit cuite cuits cuites bouilli bouillie bouillis bouillies vapeur eau four
  roti rotie rotis roties grille grillee grilles grillees poele poelee poeles poelees
  nature standard courant courante moyen moyenne aliment sans avec non sel sale salee sales salees ajoute precision
  chair pulpe peau viande pepin pepins noyau entier entiere demi ecreme egoutte egouttee environ
  mg minimum maximum matiere matieres grasse grasses`);
const NEUTRES_TETE = new Set([...NEUTRES, 'blanc', 'blanche']);
const CRU = liste('cru crue crus crues');
const CUIT = liste('cuit cuite cuits cuites');
const CUISSONS = new Set([...CUIT, ...liste(`bouilli bouillie bouillis bouillies vapeur roti rotie rotis roties
  grille grillee grilles grillees poele poelee poeles poelees frit frite frits frites dur poche brouille braise braisee`)]);
const SECHES = liste('poudre deshydrate deshydratee deshydrates deshydratees lyophilise lyophilisee moulu moulue soluble');
const FAMILLE = { '07': 1, '08': 1, '10': 1, '01': 2, '11': 3 };
const ETAT_GROUPE = { '02': 'cru', '03': 'cuit', '04': 'cuit' };
const ETAT_SOUS_GROUPE = { tubercules: 'cuit', legumineuses: 'cuit', oeufs: 'cru' };
const ALIAS = {
  patate: 'pomme de terre', patates: 'pomme de terre', frites: 'pomme de terre frite',
  yoghourt: 'yaourt', yogourt: 'yaourt', coca: 'cola',
  spaghetti: 'pates seches', spaghettis: 'pates seches', coquillettes: 'pates seches', penne: 'pates seches',
};

const minuscule = (t) => t.toLowerCase().replaceAll('œ', 'oe').replaceAll('æ', 'ae').replaceAll('’', "'");
export const pli = (t) => t.normalize('NFD').replace(/\p{M}/gu, '');
const mots = (t) => minuscule(t).normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? [];
const racine = (m) => (m.length >= 4 && /[sx]$/.test(m) ? m.slice(0, -1) : m);
const sansH = (m) => m.replace(/^h/, '');
const chiffres = (m) => /^\d+$/.test(m);

function distance(a, b, maxi) {
  if (Math.abs(a.length - b.length) > maxi) return maxi + 1;
  let avant = null, ligne = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const suivante = [i];
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(ligne[j] + 1, suivante[j - 1] + 1, ligne[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
      if (avant && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, avant[j - 2] + 1);
      suivante.push(v);
    }
    if (Math.min(...suivante) > maxi) return maxi + 1;
    avant = ligne; ligne = suivante;
  }
  return ligne[b.length];
}

// [palier, finesse] ou null. palier : 0 mot entier, 1 début de mot ou accent différent, 2 faute légère.
function niveau(q, n, fautes) {
  const pq = pli(q), pn = pli(n);
  if (racine(pq) === racine(pn)) {
    const accentsOk = pq === q || racine(q).slice(1) === racine(n).slice(1);
    return [accentsOk ? 0 : 1, pq === pn ? 0 : 1];
  }
  if (pq.length >= 2 && pn.startsWith(pq)) return [1, 0];
  const tolerance = pq.length < 4 ? 0 : pq.length < 8 ? 1 : 2;
  const a = sansH(racine(pq)), b = sansH(racine(pn));
  if (fautes && tolerance && a[0] === b[0] && distance(a, b, tolerance) <= tolerance) return [2, 0];
  return null;
}

const contient = (ms, ens) => ms.some((m) => ens.has(pli(m)));
export function etat(libelle) {
  const ms = mots(libelle);
  return contient(ms, CRU) ? 'cru' : contient(ms, CUISSONS) ? 'cuit' : null;
}

function decouper(libelle) {
  const hors = libelle.replace(/\([^)]*\)?/g, ' ');
  const v = hors.indexOf(',');
  const tete = v < 0 ? hors : hors.slice(0, v), suite = v < 0 ? '' : hors.slice(v + 1);
  const variantes = minuscule(tete).split(/\sou\s/)
    .map((x) => mots(x).filter((m) => !VIDES.has(pli(m)) && !NEUTRES_TETE.has(pli(m)) && !chiffres(m)))
    .filter((x) => x.length);
  return [variantes, mots(suite).filter((m) => !VIDES.has(pli(m)) && !NEUTRES.has(pli(m)) && !chiffres(m))];
}

const comparer = (a, b) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return a.length - b.length;
};

function cle(requete, etatVoulu, aliment, fautes) {
  const lib = aliment.libelle, tous = mots(lib);
  let palier = 0, finesse = 0;
  for (const q of requete) {
    const trouves = tous.map((n) => niveau(q, n, fautes)).filter(Boolean).sort(comparer);
    if (!trouves.length) return null;
    palier = Math.max(palier, trouves[0][0]); finesse = Math.max(finesse, trouves[0][1]);
  }
  const [variantes, extra] = decouper(lib);
  let couverture = 0, premier = 1;
  for (const v of variantes) {
    const vus = v.map((m) => requete.some((q) => niveau(q, m, fautes)));
    couverture = Math.max(couverture, vus.filter(Boolean).length / v.length);
    if (vus[0]) premier = 0;
  }
  const e = etat(lib);
  const attendu = ETAT_SOUS_GROUPE[aliment.sous_groupe] ?? ETAT_GROUPE[aliment.groupe];
  const plat = pli(minuscule(lib));
  const seche = contient(tous, SECHES) && !contient(requete, SECHES);
  return [palier, etatVoulu && e !== etatVoulu ? 1 : 0, premier, seche ? 1 : 0, -Math.round(couverture * 1000) / 1000, finesse,
    FAMILLE[aliment.groupe] ?? 0, plat.includes('aliment moyen') || plat.includes('sans precision') ? 0 : 1,
    extra.length, attendu && e !== attendu ? 1 : 0, tous.length, plat];
}

export function chercher(requete, aliments, limite = 20) {
  const ms = mots(requete).flatMap((a) => mots(ALIAS[pli(a)] ?? a));
  const etatVoulu = contient(ms, CRU) ? 'cru' : contient(ms, CUIT) ? 'cuit' : null;
  let utiles = ms.filter((m) => !VIDES.has(pli(m)) && !CRU.has(pli(m)) && !CUIT.has(pli(m)));
  if (!utiles.length) utiles = ms;
  let res = [];
  for (const fautes of [false, true]) {
    res = aliments.map((a) => ({ aliment: a, cle: cle(utiles, etatVoulu, a, fautes), proche: false })).filter((r) => r.cle);
    if (res.length >= 3) break;
  }
  if (res.length < 3 && utiles.length > 1) {
    const deja = new Set(res.map((r) => r.aliment));
    for (const a of aliments) {
      if (deja.has(a)) continue;
      const cles = utiles.map((q) => cle([q], etatVoulu, a, false)).filter((k) => k && k[0] === 0).sort(comparer);
      if (cles.length) res.push({ aliment: a, cle: [9 - cles.length, ...cles[0]], proche: true });
    }
  }
  return res.sort((x, y) => (x.proche - y.proche) || comparer(x.cle, y.cle)).slice(0, limite);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  let ok = 0;
  for (const { requete, attendu } of d.cas) {
    const obtenu = chercher(requete, d.aliments, 3).map((r) => r.aliment.libelle);
    if (JSON.stringify(obtenu) === JSON.stringify(attendu)) ok++; else console.log('ÉCART', requete, { attendu, obtenu });
  }
  const grand = Array.from({ length: Math.ceil(3484 / d.aliments.length) }, () => d.aliments).flat().slice(0, 3484);
  const t = performance.now(); for (const { requete } of d.cas) chercher(requete, grand);
  console.log(`${ok}/${d.cas.length} cas identiques à la référence ; ${((performance.now() - t) / d.cas.length).toFixed(1)} ms par requête sur ${grand.length} aliments`);
  process.exit(ok === d.cas.length ? 0 : 1);
}
