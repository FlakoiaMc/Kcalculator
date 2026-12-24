"""Lecture des valeurs Ciqual et contrôles qualité. Fonctions pures + autotest sur 46 fiches réelles 2025.
usage : python3 -I controles.py"""
import json, os, re

def lire_valeur(brut):
    """Texte Ciqual -> (valeur, drapeau). Une valeur absente vaut None, jamais 0."""
    t = (brut or "").strip().replace("\u00a0", " ")
    if t in ("", "-"): return None, "absent"
    if t.lower() == "traces": return 0.0, "traces"
    m = re.fullmatch(r"<\s*(\d+(?:[.,]\d+)?)", t)
    if m: return 0.0, "inferieur_a_" + m.group(1).replace(",", ".")
    if re.fullmatch(r"\d+(?:[.,]\d+)?", t): return float(t.replace(",", ".")), None
    raise ValueError(f"valeur inattendue : {brut!r}")  # on s'arrête : ne jamais deviner

def energie_calculee(p, g, l, fibres=None, alcool=None, polyols=None, acides=None):
    """kcal pour 100, coefficients du règlement UE 1169/2011 (annexe XIV). Glucides = sans les fibres."""
    if None in (p, g, l): return None
    return 4*p + 4*g + 9*l + 2*(fibres or 0) + 7*(alcool or 0) + 2.4*(polyols or 0) + 3*(acides or 0)

def controler(kcal, p, g, l, fibres=None, sucres=None, satures=None, sel=None, kj=None, alcool=None, polyols=None, acides=None, plancher=20, relatif=0.15):
    """Liste d'anomalies. Vide = cohérent."""
    e = []
    for nom, v in dict(kcal=kcal, proteines=p, glucides=g, lipides=l).items():
        if v is None: e.append(f"{nom} absent")
    for nom, v in dict(proteines=p, glucides=g, lipides=l, fibres=fibres, sucres=sucres, satures=satures, sel=sel).items():
        if v is not None and not 0 <= v <= 100: e.append(f"{nom} hors de 0..100")
    if kcal is not None and not 0 <= kcal <= 902: e.append("kcal hors de 0..902")
    if None not in (p, g, l) and p + g + l + (fibres or 0) + (sel or 0) > 105: e.append("somme des macros > 105 g")
    if None not in (sucres, g) and sucres > g + 0.5: e.append("sucres > glucides")
    if None not in (satures, l) and satures > l + 0.5: e.append("saturés > lipides")
    if kj and kcal and not 3.9 <= kj / kcal <= 4.5: e.append("kJ et kcal incompatibles")
    c = energie_calculee(p, g, l, fibres, alcool, polyols, acides)
    if None not in (c, kcal):
        if abs(kcal - c) > max(plancher, relatif * max(kcal, c)):
            r = kcal / c if c else 0
            e.append("kcal semble être en kJ" if 3.8 <= r <= 4.6 else f"kcal {kcal:.0f} contre {c:.0f} calculées")
    return e

if __name__ == "__main__":
    for brut, attendu in {"12,5": (12.5, None), "-": (None, "absent"), "": (None, "absent"), "traces": (0.0, "traces"),
                          "< 0,5": (0.0, "inferieur_a_0.5"), "<0,01": (0.0, "inferieur_a_0.01"), "0": (0.0, None), "287": (287.0, None)}.items():
        assert lire_valeur(brut) == attendu, (brut, lire_valeur(brut))
    try: lire_valeur("12;5"); raise SystemExit("aurait dû refuser")
    except ValueError: pass
    al = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "corpus_reel_2025.json"), encoding="utf-8"))["aliments"]
    lignes = []
    for a in al:
        c = energie_calculee(a["proteines"], a["glucides"], a["lipides"], a["fibres"])
        lignes.append((a["kcal"] - c, 100 * (a["kcal"] - c) / a["kcal"], a["kcal"], c, a["libelle"]))
    ab = sorted(abs(x[0]) for x in lignes); rel = sorted(abs(x[1]) for x in lignes)
    print(f"{len(al)} fiches | écart absolu médian {ab[len(ab)//2]:.1f} kcal, max {ab[-1]:.1f} | relatif médian {rel[len(rel)//2]:.1f} %, max {rel[-1]:.1f} %")
    for x in sorted(lignes, key=lambda x: -abs(x[0]))[:7]: print(f"  {x[0]:+6.1f} kcal ({x[1]:+5.1f} %) table {x[2]:6.1f} calcul {x[3]:6.1f}  {x[4]}")
    for x in sorted(lignes, key=lambda x: -abs(x[1]))[:5]: print(f"  {x[1]:+5.1f} % ({x[0]:+.1f} kcal)  {x[4]}")
    print("rejets avec le seuil max(20 kcal, 15 %) :", [a["libelle"] for a in al if controler(a["kcal"], a["proteines"], a["glucides"], a["lipides"], a["fibres"], a["sucres"], kj=a["kj"])])
    print("sans compter les fibres :", max((abs(a["kcal"] - energie_calculee(a["proteines"], a["glucides"], a["lipides"])), a["libelle"]) for a in al))
    # fautes typiques d'une base participative
    print(controler(2252, 6.3, 57.5, 30.9), controler(539, 6.3, 57.5, None), controler(539, 6.3, 57.5, 30.9, sucres=56.3, satures=10.6, sel=0.107), controler(100, 6.3, 57.5, 30.9))
