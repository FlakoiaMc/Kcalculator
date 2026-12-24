"""Règle de classement de la recherche locale d'aliments (référence à porter en Swift).

Fonctions pures, bibliothèque standard seulement. Aucun poids à régler : le tri est une
clé lexicographique, donc explicable et reproductible.
Un aliment = {"libelle": str, "groupe": "01".."11", "sous_groupe": str facultatif}.
"""
import re
import unicodedata

VIDES = set("de du des d la le les l au aux a en et ou un une par ex etc".split())
# Mots qui décrivent un état ou une précision, pas un autre aliment.
NEUTRES = set(
    "cru crue crus crues cuit cuite cuits cuites bouilli bouillie bouillis bouillies vapeur eau four "
    "roti rotie rotis roties grille grillee grilles grillees poele poelee poeles poelees "
    "nature standard courant courante moyen moyenne aliment sans avec non sel sale salee sales salees ajoute precision "
    "chair pulpe peau viande pepin pepins noyau entier entiere demi ecreme egoutte egouttee environ "
    "mg minimum maximum matiere matieres grasse grasses".split())
# Neutres seulement dans la tête du libellé : « Riz blanc », « Pain blanc », mais pas « Oeuf, blanc ».
NEUTRES_TETE = NEUTRES | {"blanc", "blanche"}
CRU = {"cru", "crue", "crus", "crues"}
CUIT = {"cuit", "cuite", "cuits", "cuites"}
CUISSONS = CUIT | set(
    "bouilli bouillie bouillis bouillies vapeur roti rotie rotis roties grille grillee grilles grillees "
    "poele poelee poeles poelees frit frite frits frites dur poche brouille braise braisee".split())
# Formes sèches ou concentrées : 100 g de café moulu ne sont pas 100 g de café. Reculées si la requête ne les nomme pas.
SECHES = set("poudre deshydrate deshydratee deshydrates deshydratees lyophilise lyophilisee moulu moulue soluble".split())
# 0 = aliment simple ; les produits sucrés, glaces et aides culinaires passent après, puis les plats, puis le bébé.
FAMILLE = {"07": 1, "08": 1, "10": 1, "01": 2, "11": 3}
# État proposé d'abord. Exceptions par sous-groupe : tubercules et légumes secs cuits, œufs crus.
ETAT_GROUPE = {"02": "cru", "03": "cuit", "04": "cuit"}
ETAT_SOUS_GROUPE = {"tubercules": "cuit", "legumineuses": "cuit", "oeufs": "cru"}
# Mots du quotidien absents de la table (extrait ; à compléter à partir des recherches sans résultat).
ALIAS = {
    "patate": "pomme de terre", "patates": "pomme de terre", "frites": "pomme de terre frite",
    "yoghourt": "yaourt", "yogourt": "yaourt", "coca": "cola",
    "spaghetti": "pates seches", "spaghettis": "pates seches", "coquillettes": "pates seches", "penne": "pates seches",
}


def minuscule(t):
    return t.lower().replace("œ", "oe").replace("æ", "ae").replace("’", "'")


def pli(t):
    """Sans accents."""
    return "".join(c for c in unicodedata.normalize("NFD", t) if not unicodedata.combining(c))


def mots(t):
    """Mots en minuscules, accents gardés. Coupe sur espaces, apostrophes, tirets, barres, ponctuation."""
    return re.findall(r"[^\W_]+", unicodedata.normalize("NFC", minuscule(t)))


def racine(m):
    """Pluriel simple replié : s ou x final, à partir de 4 lettres."""
    return m[:-1] if len(m) >= 4 and m[-1] in "sx" else m


def distance(a, b, maxi):
    """Distance d'édition avec transposition ; s'arrête au-delà de maxi."""
    if abs(len(a) - len(b)) > maxi:
        return maxi + 1
    avant, ligne = None, list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        suivante = [i]
        for j, cb in enumerate(b, 1):
            v = min(ligne[j] + 1, suivante[j - 1] + 1, ligne[j - 1] + (ca != cb))
            if avant and i > 1 and j > 1 and ca == b[j - 2] and a[i - 2] == cb:
                v = min(v, avant[j - 2] + 1)
            suivante.append(v)
        if min(suivante) > maxi:
            return maxi + 1
        avant, ligne = ligne, suivante
    return ligne[-1]


def niveau(q, n, fautes):
    """(palier, finesse) du mot cherché q face au mot n du libellé, ou None.
    palier 0 = mot entier, 1 = début de mot ou accents différents, 2 = faute légère."""
    pq, pn = pli(q), pli(n)
    if racine(pq) == racine(pn):
        # Si l'utilisateur a tapé un accent, il distingue « pâté » de « pâtes ». L'initiale est ignorée (Epinard).
        accents_ok = pq == q or racine(q)[1:] == racine(n)[1:]
        return (0 if accents_ok else 1, 0 if pq == pn else 1)
    if len(pq) >= 2 and pn.startswith(pq):
        return (1, 0)
    tolerance = 0 if len(pq) < 4 else 1 if len(pq) < 8 else 2
    # Même initiale exigée (« œuf » ne doit pas ramener « bœuf ») ; le h muet est ignoré (« aricot »).
    a, b = racine(pq).removeprefix("h"), racine(pn).removeprefix("h")
    if fautes and tolerance and a[:1] == b[:1] and distance(a, b, tolerance) <= tolerance:
        return (2, 0)
    return None


def etat(libelle):
    p = {pli(m) for m in mots(libelle)}
    if p & CRU:
        return "cru"
    return "cuit" if p & CUISSONS else None


def decouper(libelle):
    """Tête (avant la première virgule ou parenthèse) coupée sur « ou », puis mots utiles de la suite."""
    hors = re.sub(r"\([^)]*\)?", " ", libelle)
    tete, _, suite = hors.partition(",")
    variantes = []
    for v in re.split(r"\sou\s", minuscule(tete)):
        utiles = [m for m in mots(v) if pli(m) not in VIDES | NEUTRES_TETE and not m.isdigit()]
        if utiles:
            variantes.append(utiles)
    extra = [m for m in mots(suite) if pli(m) not in VIDES | NEUTRES and not m.isdigit()]
    return variantes, extra


def cle(requete_mots, etat_voulu, aliment, fautes):
    """Clé de tri d'un aliment, ou None s'il ne contient pas tous les mots cherchés."""
    lib = aliment["libelle"]
    tous = mots(lib)
    palier = finesse = 0
    for q in requete_mots:
        trouves = [r for r in (niveau(q, n, fautes) for n in tous) if r]
        if not trouves:
            return None
        p, f = min(trouves)
        palier, finesse = max(palier, p), max(finesse, f)
    variantes, extra = decouper(lib)
    couverture, premier = 0.0, 1
    for v in variantes:
        vus = [any(niveau(q, m, fautes) for q in requete_mots) for m in v]
        couverture = max(couverture, sum(vus) / len(v))
        if vus[0]:
            premier = 0
    e = etat(lib)
    attendu = ETAT_SOUS_GROUPE.get(aliment.get("sous_groupe")) or ETAT_GROUPE.get(aliment["groupe"])
    plats = pli(minuscule(lib))
    seche = {pli(m) for m in tous} & SECHES and not {pli(q) for q in requete_mots} & SECHES
    return (
        palier,
        int(bool(etat_voulu) and e != etat_voulu),
        premier,
        int(bool(seche)),
        -round(couverture, 3),
        finesse,
        FAMILLE.get(aliment["groupe"], 0),
        0 if "aliment moyen" in plats or "sans precision" in plats else 1,
        len(extra),
        int(bool(attendu) and e != attendu),
        len(tous),
        plats,
    )


def chercher(requete, aliments, limite=20):
    """Résultats triés. Chaque élément : (clé, aliment, proche) ; proche = tous les mots ne sont pas trouvés."""
    ms = mots(requete)
    ms = [m for a in ms for m in mots(ALIAS.get(pli(a), a))]
    etat_voulu = "cru" if any(pli(m) in CRU for m in ms) else "cuit" if any(pli(m) in CUIT for m in ms) else None
    utiles = [m for m in ms if pli(m) not in VIDES | CRU | CUIT] or ms
    res = []
    for fautes in (False, True):  # les fautes ne sont cherchées que si le reste donne moins de 3 résultats
        res = [(k, a, False) for a in aliments if (k := cle(utiles, etat_voulu, a, fautes))]
        if len(res) >= 3:
            break
    if len(res) < 3 and len(utiles) > 1:  # complément : aliments qui contiennent une partie des mots
        deja = {id(a) for _, a, _ in res}
        for a in aliments:
            if id(a) in deja:
                continue
            cles = [k for q in utiles if (k := cle([q], etat_voulu, a, False)) and k[0] == 0]
            if cles:
                res.append(((9 - len(cles),) + min(cles), a, True))
    return sorted(res, key=lambda r: (r[2], r[0]))[:limite]
