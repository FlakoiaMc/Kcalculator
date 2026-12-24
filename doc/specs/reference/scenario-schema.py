"""Rejoue un scénario court sur schema.sql et vérifie les règles de calcul.
usage : python3 -I scenario-schema.py schema.sql base/corpus_reel_2025.json
Aucune dépendance. Sort avec le code 1 au premier écart."""
import json, math, os, sqlite3, sys, tempfile

SCHEMA, CORPUS = sys.argv[1], sys.argv[2]
AVANT_HIER, HIER, AUJ = "2026-12-22", "2026-12-23", "2026-12-24"
NUT = ("kcal", "protein", "carbs", "fat", "fiber", "sugars", "salt")
dossier = tempfile.mkdtemp()
db = sqlite3.connect(os.path.join(dossier, "kcalculator.db"), isolation_level=None)
db.row_factory = sqlite3.Row
db.executescript(open(SCHEMA, encoding="utf-8").read())
db.execute("PRAGMA foreign_keys = ON")
nb = 0

def ok(titre, obtenu, attendu, tol=0.0):
    global nb
    juste = abs(obtenu - attendu) <= tol if tol else obtenu == attendu
    print(f"{'ok   ' if juste else 'ÉCART'} {titre} : {obtenu if not isinstance(obtenu, float) else round(obtenu, 4)}"
          + ("" if juste else f" (attendu {attendu})"))
    if not juste: raise SystemExit(1)
    nb += 1

def refuse(titre, sql, args=()):
    global nb
    try: db.execute(sql, args)
    except sqlite3.IntegrityError as e: print(f"ok    refusé, {titre} : {str(e)[:70]}"); nb += 1; return
    print("ÉCART accepté à tort :", titre); raise SystemExit(1)

un = lambda sql, *a: db.execute(sql, a).fetchone()
arrondi = lambda x: math.floor(x + 0.5)                      # demi vers le haut, comme Math.round

# ------------------------------------------------------------------ règles (à porter en TypeScript)
def aliment(code): return un("SELECT * FROM food_current WHERE source = 'ciqual' AND source_code = ?", code)["id"]

def creer_entree(jour, heure, repas, nom, portions=1, a_verifier=0):
    return db.execute("INSERT INTO entry (day, time, meal, name, portions, needs_review) VALUES (?,?,?,?,?,?)",
                      (jour, heure, repas, nom, portions, a_verifier)).lastrowid

def ajouter_ligne(entree, food_id, quantite, unite="g", par_unite=1, origine="user"):
    pos = un("SELECT COUNT(*) n FROM entry_line WHERE entry_id = ?", entree)["n"]
    return db.execute(f"""INSERT INTO entry_line (entry_id, position, food_id, name, quantity, unit_label, unit_amount, basis, {','.join(NUT)}, origin)
        SELECT ?, ?, id, name, ?, ?, ?, basis, {','.join(NUT)}, ? FROM food_current WHERE id = ?""",
        (entree, pos, quantite, unite, par_unite, origine, food_id)).lastrowid

def copier_jour(source, cible):
    """Quantités recopiées, valeurs relues dans la fiche. Une entrée sans ligne (en attente) n'est pas copiée."""
    copiees, ignorees = 0, 0
    for e in db.execute("SELECT * FROM entry WHERE day = ? ORDER BY time, id", (source,)).fetchall():
        if not un("SELECT COUNT(*) n FROM entry_line WHERE entry_id = ?", e["id"])["n"]: ignorees += 1; continue
        neuve = creer_entree(cible, e["time"], e["meal"], e["name"], e["portions"], e["needs_review"])
        cols = ",".join(f"CASE WHEN f.id IS NOT NULL AND f.basis = l.basis THEN f.{n} ELSE l.{n} END" for n in NUT)
        db.execute(f"""INSERT INTO entry_line (entry_id, position, food_id, barcode, name, quantity, unit_label, unit_amount, basis, {','.join(NUT)}, origin)
            SELECT ?, l.position, l.food_id, l.barcode, l.name, l.quantity, l.unit_label, l.unit_amount, l.basis, {cols}, l.origin
            FROM entry_line l LEFT JOIN food_current f ON f.id = l.food_id WHERE l.entry_id = ? ORDER BY l.position""", (neuve, e["id"]))
        copiees += 1
    return copiees, ignorees

def activer(setup, jour):
    db.execute("""INSERT INTO target_period (from_day, setup_id, setup_name, kcal, protein, carbs, fat, sport_mode, delta, rollover_cap)
        SELECT ?, id, name, kcal, protein, carbs, fat, sport_mode, delta,
               COALESCE((SELECT rollover_cap FROM target_period ORDER BY from_day DESC LIMIT 1), 0) FROM setup WHERE id = ?
        ON CONFLICT (from_day) DO UPDATE SET setup_id = excluded.setup_id, setup_name = excluded.setup_name, kcal = excluded.kcal,
          protein = excluded.protein, carbs = excluded.carbs, fat = excluded.fat, sport_mode = excluded.sport_mode, delta = excluded.delta""", (jour, setup))

def cible(jour):
    return un("SELECT * FROM target_period WHERE from_day <= ? ORDER BY from_day DESC LIMIT 1", jour) \
        or un("SELECT * FROM target_period ORDER BY from_day LIMIT 1")

def budget(jour):
    """cible + sport du jour + report. Le report est le reste d'hier, report compris, entre 0 et le plafond."""
    p = cible(jour)
    net = un("SELECT TOTAL(net_kcal) k FROM workout WHERE day = ?", jour)["k"]
    sport = arrondi((1 + p["delta"]) * net) if p["sport_mode"] == "daily" else 0
    report = 0
    if p["rollover_cap"]:
        hier = un("SELECT date(?, '-1 day') j", jour)["j"]
        t = un("SELECT * FROM day_total WHERE day = ?", hier)
        if t and not t["pending"] and not t["kcal_unknown"]:
            report = max(0, min(p["rollover_cap"], budget(hier)["kcal"] - arrondi(t["kcal"])))
    kcal = p["kcal"] + sport + report
    return {"kcal": kcal, "sport": sport, "report": report, "protein": p["protein"], "fat": p["fat"],
            "carbs": arrondi(max(0, kcal - 4 * p["protein"] - 9 * p["fat"]) / 4)}

# ------------------------------------------------------------------ scénario demandé
corpus = json.load(open(CORPUS, encoding="utf-8"))["aliments"]
db.executemany("INSERT INTO food (source, source_code, name, food_group, food_subgroup, kcal, protein, carbs, fat, fiber, sugars) VALUES ('ciqual',?,?,?,?,?,?,?,?,?,?)",
               [(a["code"], a["libelle"], a["groupe"], a.get("sous_groupe"), a["kcal"], a["proteines"], a["glucides"], a["lipides"], a["fibres"], a["sucres"]) for a in corpus])
oeuf, riz, tomate = aliment("22000"), aliment("9104"), aliment("20385")
db.executemany("INSERT INTO food_unit (food_id, label, kind, amount, origin) VALUES (?,?,?,?,?)", [(oeuf, "œuf", "piece", 50, "reference"), (tomate, "tomate", "piece", 120, "reference"), (riz, "bol", "bol", 150, "reference")])
print(f"base : {un('SELECT COUNT(*) n FROM food')['n']} aliments réels, SQLite {sqlite3.sqlite_version}\n")

print("1. Ajouter un aliment personnel")
barre = db.execute("INSERT INTO food (source, name, kcal, protein, carbs, fat) VALUES ('personal', 'Barre maison', 400, 8, 60, 14.2)").lastrowid
ok("kcal pour 100 g", un("SELECT kcal FROM food_current WHERE id = ?", barre)["kcal"], 400.0)

print("2. Créer hier une entrée à trois lignes : 2 œufs, 150 g de riz cuit, 1 tomate")
maintien = db.execute("INSERT INTO setup (name, goal, kcal, protein, carbs, fat, origin) VALUES ('Maintien', 'maintenance', 2451, 144, 271, 88, 'estimated')").lastrowid
activer(maintien, HIER)
dej = creer_entree(HIER, "12:30", "lunch", "Œufs, riz, tomate")
ajouter_ligne(dej, oeuf, 2, "œuf", 50); l_riz = ajouter_ligne(dej, riz, 150); ajouter_ligne(dej, tomate, 1, "tomate", 120)
t = un("SELECT * FROM entry_total WHERE entry_id = ?", dej)
for n, v in dict(kcal=395.54, protein=18.245, carbs=54.288, fat=10.88).items(): ok(n, t[n], v, 1e-9)

print("3. Changer les portions, puis les calories")
db.execute("UPDATE entry SET portions = 2 WHERE id = ?", (dej,))
ok("2 portions", un("SELECT kcal FROM entry_total WHERE entry_id = ?", dej)["kcal"], 791.08, 1e-9)
ok("la ligne de riz garde sa quantité", un("SELECT quantity FROM entry_line WHERE id = ?", l_riz)["quantity"], 150.0)
une = un("SELECT kcal / portions u FROM entry_total WHERE entry_id = ?", dej)["u"]
db.execute("UPDATE entry SET portions = ? WHERE id = ?", (600 / une, dej))
ok("600 kcal demandées", un("SELECT kcal FROM entry_total WHERE entry_id = ?", dej)["kcal"], 600.0, 1e-9)
ok("portions obtenues", un("SELECT portions FROM entry WHERE id = ?", dej)["portions"], 1.5169, 1e-4)
ok("avec 1,52 portion arrondie, on lirait", arrondi(1.52 * une), 601)
db.execute("UPDATE entry SET portions = 1 WHERE id = ?", (dej,))
seul = creer_entree(AVANT_HIER, "12:00", "lunch", ""); lg = ajouter_ligne(seul, riz, 100)
db.execute("UPDATE entry_line SET quantity = quantity * 200 / (factor * kcal) WHERE id = ?", (lg,))
ok("une seule ligne, 200 kcal demandées : grammes de riz", un("SELECT quantity FROM entry_line WHERE id = ?", lg)["quantity"], 129.0323, 1e-4)

print("4. Copier le jour")
gouter = creer_entree(HIER, "16:30", "snack", "Barre maison"); ajouter_ligne(gouter, barre, 40)
hier_avant = un("SELECT kcal, fiber, fiber_unknown FROM day_total WHERE day = ?", HIER)
ok("total d'hier", hier_avant["kcal"], 555.54, 1e-9)
ok("fibres d'hier, « au moins »", hier_avant["fiber"], 3.324, 1e-9); ok("lignes sans fibres connues", hier_avant["fiber_unknown"], 1)
ok("entrées copiées, ignorées", copier_jour(HIER, AUJ), (2, 0))
ok("total d'aujourd'hui, identique", un("SELECT kcal FROM day_total WHERE day = ?", AUJ)["kcal"], 555.54, 1e-9)
db.execute("UPDATE entry_line SET quantity = 200 WHERE name LIKE 'Riz%' AND entry_id IN (SELECT id FROM entry WHERE day = ?)", (AUJ,))
ok("riz passé à 200 g aujourd'hui", un("SELECT kcal FROM day_total WHERE day = ?", AUJ)["kcal"], 633.04, 1e-9)
ok("hier n'a pas bougé", un("SELECT kcal FROM day_total WHERE day = ?", HIER)["kcal"], 555.54, 1e-9)

print("5. Changer de setup")
seche = db.execute("INSERT INTO setup (name, goal, kcal, protein, carbs, fat, delta, origin) VALUES ('Sèche', 'cut', 1961, 192, 136, 72, -0.2, 'estimated')").lastrowid
activer(seche, AUJ)
ok("cible d'aujourd'hui", cible(AUJ)["kcal"], 1961); ok("cible d'hier", cible(HIER)["kcal"], 2451)
ok("cible d'un jour antérieur au premier setup", cible(AVANT_HIER)["kcal"], 2451)
db.execute("UPDATE setup SET kcal = 2500, carbs = 283 WHERE id = ?", (maintien,))
ok("setup d'hier modifié après coup, cible d'hier", cible(HIER)["kcal"], 2451)
db.execute("DELETE FROM setup WHERE id = ?", (maintien,))
ok("setup d'hier supprimé, sa cible reste", (cible(HIER)["kcal"], cible(HIER)["setup_name"], cible(HIER)["setup_id"]), (2451, "Maintien", None))
ok("reste d'aujourd'hui : 1 961 − 633", budget(AUJ)["kcal"] - arrondi(un("SELECT kcal FROM day_total WHERE day = ?", AUJ)["kcal"]), 1328)

# ------------------------------------------------------------------ règles arbitrées
print("\n6. Produit inconnu, puis trouvé")
inconnue = creer_entree(HIER, "20:00", "dinner", "Produit à compléter")
db.execute("INSERT INTO entry_line (entry_id, position, barcode, name, quantity) VALUES (?, 0, '3000000000001', 'Produit 3000000000001', 125)", (inconnue,))
ok("total connu, inchangé", un("SELECT kcal FROM day_total WHERE day = ?", HIER)["kcal"], 555.54, 1e-9)
ok("lignes à compléter", un("SELECT kcal_unknown FROM day_total WHERE day = ?", HIER)["kcal_unknown"], 1)
ok("codes à chercher", [r["barcode"] for r in db.execute("SELECT DISTINCT barcode FROM entry_line WHERE barcode IS NOT NULL AND kcal IS NULL")], ["3000000000001"])
ok("la copie garde la ligne à compléter", copier_jour(HIER, "2026-12-25"), (3, 0))
skyr = db.execute("INSERT INTO food (source, source_code, name, kcal, protein, carbs, fat) VALUES ('off', '3000000000001', 'Yaourt test', 60, 10, 4, 0.2)").lastrowid
n = db.execute(f"UPDATE entry_line SET food_id = f.id, name = f.name, basis = f.basis, {','.join(f'{x} = f.{x}' for x in NUT)} FROM food_current f WHERE f.id = ? AND entry_line.barcode = f.source_code AND entry_line.kcal IS NULL", (skyr,)).rowcount
ok("lignes complétées, original et copie", n, 2)
ok("total d'hier complété", un("SELECT kcal FROM day_total WHERE day = ?", HIER)["kcal"], 630.54, 1e-9)

print("7. Photo en attente")
photo = creer_entree(AUJ, "19:45", "dinner", "Photo à analyser", 1, 1)
analyse = db.execute("INSERT INTO analysis (entry_id, kind) VALUES (?, 'photo')", (photo,)).lastrowid
ok("repas en attente aujourd'hui", un("SELECT pending FROM day_total WHERE day = ?", AUJ)["pending"], 1)
ok("copie d'un jour avec une photo en attente", copier_jour(AUJ, "2026-12-26"), (2, 1))
refuse("deux analyses ouvertes pour une entrée", "INSERT INTO analysis (entry_id, kind) VALUES (?, 'photo')", (photo,))

db.execute("UPDATE analysis SET state = 'answered', response = '{\"statut\":\"ok\"}' WHERE id = ?", (analyse,))
refuse("relancer une analyse dont la réponse est déjà là", "INSERT INTO analysis (entry_id, kind) VALUES (?, 'photo')", (photo,))

print("8. Fiche corrigée : la copie prend la correction, le passé non")
db.execute("INSERT INTO food_correction (food_id, field, value) VALUES (?, 'kcal', 450)", (barre,))
copier_jour(HIER, "2026-12-27")
q = "SELECT TOTAL(l.factor * l.kcal) k FROM entry_line l JOIN entry e ON e.id = l.entry_id WHERE l.food_id = ? AND e.day = ?"
ok("hier, 40 g à 400", un(q, barre, HIER)["k"], 160.0, 1e-9); ok("copie, 40 g à 450", un(q, barre, "2026-12-27")["k"], 180.0, 1e-9)

ref = os.path.join(dossier, "ciqual.sqlite"); r = sqlite3.connect(ref)
r.executescript("CREATE TABLE food (code TEXT PRIMARY KEY, name TEXT, food_group TEXT, food_subgroup TEXT, kcal REAL, protein REAL, carbs REAL, fat REAL, fiber REAL, sugars REAL, salt REAL);")
r.execute("INSERT INTO food VALUES ('9104','Riz blanc, cuit, sans sel ajouté','03',NULL,150,3.15,33.2,0.7,1.4,0,0)"); r.commit(); r.close()
db.execute("INSERT INTO food_correction (food_id, field, value) VALUES (?, 'protein', 3.5)", (riz,))
db.execute("ATTACH ? AS ref", (ref,))
db.execute(f"""INSERT INTO main.food (source, source_code, name, food_group, food_subgroup, {','.join(NUT)})
    SELECT 'ciqual', code, name, food_group, food_subgroup, {','.join(NUT)} FROM ref.food WHERE true
    ON CONFLICT (source, source_code) DO UPDATE SET name = excluded.name, {','.join(f'{x} = excluded.{x}' for x in NUT)}""")
db.execute("DETACH ref")
m = un("SELECT id, kcal, protein FROM food_current WHERE source_code = '9104'")
ok("nouvelle version de Ciqual : même id, nouvelle valeur, correction gardée", (m["id"], m["kcal"], m["protein"]), (riz, 150.0, 3.5))
ok("riz d'hier, inchangé", un("SELECT factor * kcal k FROM entry_line WHERE id = ?", l_riz)["k"], 232.5, 1e-9)

print("9. Sport et report")
j = ["2027-01-0%d" % i for i in range(1, 6)]
jour = db.execute("INSERT INTO setup (name, goal, kcal, protein, carbs, fat, delta, sport_mode, origin) VALUES ('Sèche au jour le jour', 'cut', 1961, 192, 136, 72, -0.2, 'daily', 'estimated')").lastrowid
activer(jour, j[0]); db.execute("UPDATE target_period SET rollover_cap = 200 WHERE from_day = ?", (j[0],))
libre = db.execute("INSERT INTO food (source, name, basis, kcal, protein, carbs, fat) VALUES ('personal', 'Assiette au restaurant', 'piece', 100, 0, 0, 0)").lastrowid
def manger(jour_, kcal): ajouter_ligne(creer_entree(jour_, "12:00", "lunch", "Repas"), libre, kcal / 100, "assiette", 1)
db.execute("INSERT INTO workout (day, time, activity_id, name, minutes, met, net_kcal) VALUES (?, '18:00', 'running', 'Course', 60, 10, ?)", (j[0], 1780 / 24 * 1 * (10 - 1.4)))
b = budget(j[0]); ok("jour de course : budget, sport, glucides", (b["kcal"], b["sport"], b["carbs"]), (2471, 510, 264))
manger(j[0], 2100); b = budget(j[1]); ok("lendemain : reste 371, report plafonné", (b["report"], b["kcal"], b["carbs"]), (200, 2161, 186))
manger(j[1], 2011); ok("surlendemain : reste affiché 150, report", budget(j[2])["report"], 150)
manger(j[2], 2500); ok("après un dépassement, report", budget(j[3])["report"], 0)
ok("après un jour sans rien de noté, report", budget(j[4])["report"], 0)
manger(j[3], 1000); db.execute("INSERT INTO entry_line (entry_id, position, barcode, name, quantity) SELECT id, 1, '3000000000002', 'Produit à compléter', 100 FROM entry WHERE day = ?", (j[3],))
ok("après un jour incomplet, report", budget(j[4])["report"], 0)

for c in db.execute("SELECT DISTINCT kcal, protein, carbs, fat FROM target_period").fetchall():
    ok(f"sans sport ni report, glucides recalculés ({c['kcal']} kcal)", arrondi((c["kcal"] - 4 * c["protein"] - 9 * c["fat"]) / 4), c["carbs"])

print("10. Recette : 2 400 kcal pour 4 portions, 1 200 g une fois cuite, 250 g dans l'assiette")
chili = db.execute("INSERT INTO recipe (name, yield_portions, cooked_weight) VALUES ('Chili', 4, 1200)").lastrowid
db.execute("INSERT INTO recipe_line (recipe_id, position, name, quantity, unit_label, unit_amount, basis, kcal) VALUES (?, 0, 'Tout', 24, 'part', 1, 'piece', 100)", (chili,))
e = creer_entree("2027-01-10", "20:00", "dinner", "Chili", 250 / 1200 * 4)
db.execute("INSERT INTO entry_line (entry_id, position, name, quantity, unit_label, unit_amount, basis, kcal) SELECT ?, position, l.name, quantity / yield_portions, unit_label, unit_amount, basis, kcal FROM recipe_line l JOIN recipe r ON r.id = l.recipe_id WHERE r.id = ?", (e, chili))
ok("portions notées", un("SELECT portions FROM entry WHERE id = ?", e)["portions"], 0.8333, 1e-4); ok("kcal", un("SELECT kcal FROM entry_total WHERE entry_id = ?", e)["kcal"], 500.0, 1e-9)

print("11. Ce que la base refuse")
refuse("cible incohérente", "INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES ('Faux', 2964, 175, 300, 95)")
refuse("nom de setup en double, casse différente", "INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES ('sèche', 2000, 150, 193, 70)")
refuse("nombre écrit avec une virgule", "INSERT INTO food (source, name, kcal) VALUES ('personal', 'Virgule', '12,5')")
refuse("portions à zéro", "UPDATE entry SET portions = 0 WHERE id = ?", (dej,))
refuse("date impossible", "INSERT INTO entry (day, time, meal, name) VALUES ('2026-02-30', '12:00', 'lunch', 'x')")
refuse("heure impossible", "INSERT INTO entry (day, time, meal) VALUES ('2026-12-24', '29:00', 'lunch')")
refuse("valeur négative", "INSERT INTO food (source, name, kcal) VALUES ('personal', 'Négatif', -1)")
refuse("même code-barres deux fois", "INSERT INTO food (source, source_code, name) VALUES ('off', '3000000000001', 'Doublon')")

print("12. Supprimer, puis exporter")
db.execute("DELETE FROM entry WHERE id = ?", (photo,))
ok("analyse supprimée avec l'entrée", un("SELECT COUNT(*) n FROM analysis")["n"], 0)
db.execute("DELETE FROM food WHERE id = ?", (barre,))
ok("aliment supprimé, la ligne d'hier garde ses valeurs", un("SELECT food_id, factor * kcal k FROM entry_line WHERE entry_id = ?", gouter)["k"], 160.0, 1e-9)
avant = un("SELECT COUNT(*) n, TOTAL(kcal) k FROM entry_total"); sortie = os.path.join(dossier, "export.db")
db.execute("VACUUM INTO ?", (sortie,)); x = sqlite3.connect(sortie)
ok("export : intégrité", x.execute("PRAGMA integrity_check").fetchone()[0], "ok"); ok("export : version", x.execute("PRAGMA user_version").fetchone()[0], 1)
ok("export : entrées et calories identiques", x.execute("SELECT COUNT(*), TOTAL(kcal) FROM entry_total").fetchone(), (avant["n"], avant["k"]))
ok("clés étrangères rompues", len(db.execute("PRAGMA foreign_key_check").fetchall()), 0)
ecart = max(abs(r["a"] - r["b"]) for r in db.execute("SELECT d.kcal a, TOTAL(e.kcal) b FROM day_total d JOIN entry_total e USING (day) GROUP BY day"))
ok("total du jour = somme des entrées, tous les jours", ecart < 1e-9, True)
ok("le total d'un jour passe par l'index", any("entry_by_day" in r["detail"] for r in db.execute("EXPLAIN QUERY PLAN SELECT * FROM day_total WHERE day = ?", (HIER,))), True)
ok("un code-barres passe par l'index", any("SEARCH f USING" in r["detail"] and "source_code=?" in r["detail"] for r in db.execute("EXPLAIN QUERY PLAN SELECT * FROM food_current WHERE source = 'off' AND source_code = ?", ("x",))), True)
print(f"\n{nb} vérifications, 0 écart. {un('SELECT COUNT(*) n FROM sqlite_schema WHERE type = ?', 'table')['n']} tables, {un('SELECT COUNT(*) n FROM sqlite_schema WHERE type = ?', 'view')['n']} vues.")
