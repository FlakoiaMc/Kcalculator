// Décomposer un plat emballé : retrouver le poids de ses ingrédients à partir de l'étiquette (P13).
// À porter en TypeScript dans src/core/. Fonctions pures. Contrôle : node decomposer.mjs <chemin de ciqual.sqlite>
//
// Open Food Facts donne la liste des ingrédients, dans l'ordre du plus lourd au plus léger, quelques pourcentages écrits
// sur l'emballage, une première estimation de chaque poids, et le code Ciqual de chacun quand il le connaît.
// Le calage part de cette estimation et cherche les poids qui redonnent l'étiquette sans casser l'ordre ni les pourcentages écrits.
//
// Mesuré le 25 décembre 2026 sur les 150 plats préparés les plus scannés en France : 68 se décomposent, en 5 ms, à 2 % près ;
// 62 n’ont pas assez d’ingrédients connus, ou pas de calories ; 20 ne retombent pas sur l’étiquette, souvent parce qu’elle est fausse.

/** Colonne de la fiche, champ de l'étiquette pour 100 g, poids dans le calage : les calories comptent en vingtièmes, comme des grammes. */
const NUTRIMENTS = [['kcal', 1 / 20], ['protein', 1], ['carbs', 1], ['fat', 1.5], ['salt', 2], ['sugars', 0.5], ['fiber', 0.5]];
const RAIDE = 400; // tenir les pourcentages écrits et l'ordre de la liste
const SOUPLE = 0.6; // sinon, rester près de l'estimation d'Open Food Facts
export const COUVERTURE = 0.9; // part du poids dont l'aliment est connu
export const ECART_KCAL = 0.1; // sur l'étiquette
export const ECART_MACRO = 2.5; // g pour 100 g

/** Un ingrédient composé (« tomates : tomates, jus de tomates ») vaut ses parties, si toutes sont connues. */
const feuilles = (liste, connu) =>
  (liste ?? []).flatMap((i) => {
    const parts = i.ingredients && feuilles(i.ingredients, connu);
    return parts?.length && !connu(i.ciqual) && parts.every((p) => connu(p.ciqual)) ? parts : [i];
  });

/** Le point le plus proche dont les parts sont positives et font 1. */
function ramene(v) {
  let somme = 0, seuil = 0;
  [...v].sort((a, b) => b - a).forEach((x, i) => { somme += x; const s = (somme - 1) / (i + 1); if (x > s) seuil = s; });
  return v.map((x) => Math.max(x - seuil, 0));
}

/**
 * ingredients : [{ nom, ciqual, estime, ecrit?, ingredients? }], en % ; etiquette : { kcal, protein, … } pour 100 g, null si inconnu ;
 * fiche(code) : la fiche Ciqual, ou undefined. Rend [{ code, part }], parts de 0 à 1, ou null : le plat se note tel quel.
 */
export function decomposer(ingredients, etiquette, fiche) {
  if (etiquette.kcal == null) return null;
  const connu = (code) => code != null && fiche(code)?.kcal != null;
  const tous = feuilles(ingredients, connu);
  const total = (l) => l.reduce((s, i) => s + (i.estime ?? 0), 0);
  const l = tous.filter((i) => connu(i.ciqual));
  if (l.length < 2 || !(total(l) >= COUVERTURE * total(tous))) return null;

  const lignes = NUTRIMENTS.filter(([c]) => etiquette[c] != null);
  const A = lignes.map(([c, w]) => l.map((i) => w * (fiche(i.ciqual)[c] ?? 0)));
  const b = lignes.map(([c, w]) => w * etiquette[c]);
  const depart = ramene(l.map((i) => Math.max(i.estime ?? 0, 0.01) / Math.max(total(l), 1)));
  const pas = 1 / (A.flat().reduce((s, a) => s + a * a, 0) + 5 * RAIDE + 1);
  let x = depart, y = depart, t = 1;
  for (let tour = 0; tour < 3000; tour++) { // descente de gradient accélérée, projetée à chaque pas
    const reste = A.map((ligne, m) => ligne.reduce((s, a, i) => s + a * y[i], 0) - b[m]);
    const g = y.map((q, i) => A.reduce((s, ligne, m) => s + ligne[i] * reste[m], 0) + SOUPLE * (q - depart[i]) + (l[i].ecrit != null ? RAIDE * (q - l[i].ecrit / 100) : 0));
    for (let i = 0; i + 1 < y.length; i++) { const trop = Math.max(y[i + 1] - y[i], 0); g[i] -= RAIDE * trop; g[i + 1] += RAIDE * trop; }
    const z = ramene(y.map((q, i) => q - pas * g[i]));
    const u = (1 + Math.sqrt(1 + 4 * t * t)) / 2;
    y = z.map((q, i) => q + ((t - 1) / u) * (q - x[i]));
    [x, t] = [z, u];
  }

  // Un même aliment ne fait qu'une ligne ; sous 1 %, il disparaît, sauf le sel. Puis les parts refont 1.
  const parts = new Map();
  l.forEach((i, k) => parts.set(i.ciqual, (parts.get(i.ciqual) ?? 0) + x[k]));
  const gardes = [...parts].filter(([code, part]) => part >= 0.01 || (part >= 0.001 && fiche(code).salt > 50));
  const somme = gardes.reduce((s, [, part]) => s + part, 0);
  const rendu = gardes.map(([code, part]) => ({ code, part: part / somme })).sort((p, q) => q.part - p.part);
  const vaut = (c) => rendu.reduce((s, { code, part }) => s + part * (fiche(code)[c] ?? 0), 0);
  const juste = Math.abs(vaut('kcal') - etiquette.kcal) <= ECART_KCAL * etiquette.kcal
    && ['protein', 'carbs', 'fat'].every((c) => etiquette[c] == null || Math.abs(vaut(c) - etiquette[c]) <= ECART_MACRO);
  return juste ? rendu : null;
}

/** Ce que rend GET /api/v3.6/product/{code}?fields=ingredients, ramené aux noms ci-dessus. */
export const lire = (liste) =>
  (liste ?? []).map((i) => ({
    nom: i.text, ciqual: i.ciqual_food_code ?? i.ciqual_proxy_food_code ?? null, estime: i.percent_estimate ?? 0,
    ...(i.percent != null && { ecrit: Number(i.percent) }), ...(i.ingredients && { ingredients: lire(i.ingredients) }),
  }));

if (process.argv[1]?.endsWith('decomposer.mjs')) {
  const { DatabaseSync } = await import('node:sqlite');
  const { readFileSync } = await import('node:fs');
  const db = new DatabaseSync(process.argv[2] ?? 'public/ciqual.sqlite', { readOnly: true });
  const lit = db.prepare('SELECT * FROM food WHERE code = ?');
  const cas = JSON.parse(readFileSync(new URL('decomposer.cas.json', import.meta.url), 'utf8'));
  for (const { nom, etiquette, ingredients, attendu } of cas.plats) {
    const rendu = decomposer(ingredients, etiquette, (code) => lit.get(code));
    const vu = rendu && rendu.map(({ code, part }) => [code, Math.round(part * 1000) / 10]);
    console.log(JSON.stringify(vu) === JSON.stringify(attendu) ? '✓' : `✗ ${JSON.stringify(vu)}`, nom);
  }
}
