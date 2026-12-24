// KCalculator corrigé : mêmes formules que la V1, défauts retirés. Fonctions pures, sans état.
const somme = (liste, f) => liste.reduce((t, x) => t + f(x), 0);

export const metCourse = (minParKm) => Math.max(3, 0.85 * (60 / minParKm) + 1.5);

export const metabolismeDeBase = ({ sexe, formule, poids, taille, age, masseGrasse }) =>
  formule === 'katch'
    ? 370 + 21.6 * (poids * (1 - masseGrasse / 100))
    : 10 * poids + 6.25 * taille - 5 * age + (sexe === 'homme' ? 5 : -161);

// journee : lignes { heures, met } SANS les loisirs, qui sont toujours le reste jusqu'à 24 h.
// sports : [{ heures (par semaine), met }]. modeSport : 'lisse' (dans la cible) ou 'jour' (ajouté séance par séance).
export function depense({ bmr, journee, metLoisirs, sports, modeSport }) {
  const lisse = modeSport === 'lisse';
  const autres = somme(journee, (l) => l.heures);
  const hSport = lisse ? somme(sports, (s) => s.heures) / 7 : 0;
  const metSport = lisse ? somme(sports, (s) => s.heures * s.met) / 7 : 0;
  const loisirs = Math.max(0, 24 - autres - hSport);
  const nap = (somme(journee, (l) => l.heures * l.met) + loisirs * metLoisirs + metSport) / 24;
  return { loisirs, nap, dej: bmr * nap, heuresEnTrop: Math.max(0, autres + hSport - 24) };
}

// Une heure de sport remplace une heure de loisirs.
export const kcalNettes = ({ bmr, heures, met, metLoisirs }) => (bmr / 24) * heures * (met - metLoisirs);

// Cible non arrondie d'un jour. sportNet = 0 en mode lissé.
export const cibleBrute = ({ dej, delta, sportNet = 0 }) => (dej + sportNet) * (1 + delta);

// Pourcentages entiers dont la somme fait toujours 100 (plus forts restes).
export function pourcents(kcals) {
  const total = somme(kcals, (k) => k);
  if (!total) return kcals.map(() => 0);
  const exacts = kcals.map((k) => (k / total) * 100);
  const bas = exacts.map(Math.floor);
  const manque = 100 - somme(bas, (x) => x);
  exacts.map((x, i) => [x - bas[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .slice(0, manque).forEach(([, i]) => { bas[i] += 1; });
  return bas;
}

export function macros({ cible, bmr, poids, protParKg, lipParKg }) {
  const P = Math.round(poids * protParKg);
  const L = Math.round(poids * lipParKg);
  const reste = cible - 4 * P - 9 * L;
  const G = Math.round(Math.max(0, reste) / 4);
  const alertes = [];
  if (reste < 0) alertes.push({ code: 'macros_depassent_cible', kcal: -reste, bloquant: true });
  if (cible < bmr) alertes.push({ code: 'cible_sous_metabolisme', kcal: Math.round(bmr - cible), bloquant: false });
  const [pP, pL, pG] = pourcents([4 * P, 9 * L, 4 * G]);
  return { P, L, G, kcalMacros: 4 * P + 9 * L + 4 * G, pourcents: { P: pP, L: pL, G: pG }, alertes };
}

export function estimer({ corps, journee, metLoisirs = 1.4, sports = [], delta, protParKg, lipParKg, modeSport = 'lisse' }) {
  const bmr = metabolismeDeBase(corps);
  const d = depense({ bmr, journee, metLoisirs, sports, modeSport });
  const cible = Math.round(cibleBrute({ dej: d.dej, delta }));
  const m = macros({ cible, bmr, poids: corps.poids, protParKg, lipParKg });
  if (d.heuresEnTrop > 0) m.alertes.unshift({ code: 'journee_plus_de_24h', heures: d.heuresEnTrop, bloquant: true });
  return { bmr, ...d, cible, ...m };
}
