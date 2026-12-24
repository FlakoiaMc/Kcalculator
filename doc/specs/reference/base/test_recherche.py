"""Éprouve la règle de classement.
usage : python3 -I test_recherche.py [--reel-seul] [--table alim_AAAA_MM_JJ.xml [--groupes alim_grp_AAAA_MM_JJ.xml]]
Sans --table : 46 libellés réels 2025 (R) + libellés écrits de mémoire, non vérifiés (M).
Avec --table : la vraie table officielle (fichier XML « alim_* » de l'Anses), sans corpus de mémoire."""
import html, json, os, re, sys, time
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)  # -I retire le dossier du script ; ce dossier ne contient que du code maison
from recherche import chercher, decouper, etat, minuscule, pli

def corpus():
    a = json.load(open(os.path.join(ICI, "corpus_reel_2025.json"), encoding="utf-8"))["aliments"]
    if "--reel-seul" not in sys.argv:
        for l in open(os.path.join(ICI, "corpus_memoire.tsv"), encoding="utf-8"):
            if l.strip() and not l.startswith("#"):
                g, s, t = l.rstrip("\n").split("\t")
                a.append({"libelle": t, "groupe": g, "sous_groupe": s or None, "origine": "memoire"})
    return a

def blocs(chemin, balise):
    """Lit les blocs <BALISE>…</BALISE> sans analyseur XML strict : un « < 0,5 » non échappé ne bloque pas la lecture."""
    brut = open(chemin, "rb").read()
    try: texte = brut.decode("utf-8")
    except UnicodeDecodeError: texte = brut.decode("windows-1252")
    for b in re.findall(rf"<{balise}>(.*?)</{balise}>", texte, re.S):
        yield {k: html.unescape(v).strip() for k, v in re.findall(r"<(\w+)[^>]*>(.*?)</\1>", b, re.S)}

def table_officielle(chemin, groupes=None):
    genre = {}
    for g in blocs(groupes, "ALIM_GRP") if groupes else ():
        nom = pli(minuscule(g.get("alim_ssgrp_nom_fr", "")))
        genre[g.get("alim_ssgrp_code")] = "tubercules" if "tubercule" in nom else "legumineuses" if "legumineuse" in nom else "oeufs" if "oeuf" in nom else None
    a = [{"libelle": e.get("alim_nom_fr", ""), "groupe": e.get("alim_grp_code", "").zfill(2), "sous_groupe": genre.get(e.get("alim_ssgrp_code")),
          "code": e.get("alim_code"), "origine": "table"} for e in blocs(chemin, "ALIM")]
    if len(a) != 3484 and "--court" not in sys.argv: raise SystemExit(f"{len(a)} aliments lus au lieu de 3 484 : fichier ou lecture à revoir")
    return a

option = lambda n: sys.argv[sys.argv.index(n) + 1] if n in sys.argv else None
base = table_officielle(option("--table"), option("--groupes")) if option("--table") else corpus()
DOUZE = ["tomate", "riz", "poulet", "œuf", "pâtes", "pain", "lait", "yaourt", "comté", "saumon", "pomme", "blanquette de veau"]
AUTRES = ["tomates", "oeufs", "pates", "pâté", "tom", "yahourt", "poullet", "riz cuit", "riz cru", "poulet cru", "jus de pomme", "pomme de terre", "patate", "chocolat", "blanquette", "gruyere", "epinard", "beurre", "café", "steak haché", "haricots verts", "aricot", "lait en poudre"]
sigle = {"reel_2025": "R", "memoire": "M", "table": "T"}
print(len(base), "aliments")
for bloc in (DOUZE, AUTRES):
    for q in bloc:
        r = chercher(q, base, 3)
        print(f"{q:20s}", " | ".join(f"{a['libelle']} [{sigle[a['origine']]}{', ' + etat(a['libelle']) if etat(a['libelle']) else ''}{', proche' if p else ''}]" for _, a, p in r) or "aucun résultat")
    print()
t = time.perf_counter()
grand = base * max(1, 3484 // len(base))
for q in DOUZE: chercher(q, grand, 20)
print(f"{len(grand)} aliments : {(time.perf_counter() - t) / 12 * 1000:.0f} ms par requête en Python")
# Rang de chaque libellé réel quand on tape son premier mot utile
rangs = []
for a in base:
    if a["origine"] != "reel_2025": continue
    v, _ = decouper(a["libelle"]); mot = v[0][0]
    r = [x["libelle"] for _, x, _ in chercher(mot, base, 999)]
    rangs.append((r.index(a["libelle"]) + 1, mot, a["libelle"]))
if rangs:
    print(f"rang 1 : {sum(r == 1 for r, *_ in rangs)}/{len(rangs)} ; rang 3 ou mieux : {sum(r <= 3 for r, *_ in rangs)}/{len(rangs)}")
    for r in sorted(rangs, reverse=True)[:8]: print("  ", *r, sep=" | ")
# Robustesse : même premier résultat sans accents, au pluriel, et avec une lettre oubliée ou inversée
if not option("--table"):
    premier = lambda q: (chercher(q, base, 1) or [(0, {"libelle": None}, 0)])[0][1]["libelle"]
    sans = [q for q in DOUZE if pli(minuscule(q)) != minuscule(q)]
    print("sans accents :", sum(premier(pli(minuscule(q))) == premier(q) for q in sans), "/", len(sans))
    plur = [q for q in DOUZE if q[-1] not in "sz" and " " not in q]
    print("pluriel      :", sum(premier(q + "s") == premier(q) for q in plur), "/", len(plur))
    essais = ok = 0; rates = []
    for q in sorted({decouper(a["libelle"])[0][0][0] for a in base if a["origine"] == "reel_2025"}):
        if len(q) < 5: continue
        fautes = {q[:i] + q[i+1:] for i in range(1, len(q))} | {q[:i] + q[i+1] + q[i] + q[i+2:] for i in range(1, len(q) - 1)}
        for f in fautes - {q}:
            essais += 1; bon = premier(f) == premier(q); ok += bon
            if not bon: rates.append(f"{f} -> {premier(f)}")
    print(f"une faute    : {ok} / {essais}", rates[:12])
    if option("--cas"):
        json.dump({"note": "R = libellé réel Ciqual 2025 ; M = libellé écrit de mémoire, non vérifié. Sert à vérifier un portage de recherche.py.",
                   "aliments": [{k: a.get(k) for k in ("libelle", "groupe", "sous_groupe", "origine")} for a in base],
                   "cas": [{"requete": q, "attendu": [a["libelle"] for _, a, _ in chercher(q, base, 3)]} for q in DOUZE + AUTRES]},
                  open(option("--cas"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
