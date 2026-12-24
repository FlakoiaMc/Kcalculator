/** Produit par « npm run schema » depuis doc/specs/reference/schema.sql. Ne pas modifier à la main. */
export const SCHEMA = `-- KCalculator · schéma SQLite, version 1
--
-- Un seul fichier sur l'iPhone : kcalculator.db. Exécuté une fois, à la création.
-- Ensuite : migrations numérotées, une par changement (PRAGMA user_version).
-- À CHAQUE ouverture, avant toute requête : PRAGMA foreign_keys = ON;  (SQLite ne le retient pas)
--
-- Vérifié par scenario-schema.py : python3 -I scenario-schema.py schema.sql base/corpus_reel_2025.json
--
-- Règles de lecture
--   Noms en anglais dans le code, en français à l'écran.
--   NULL = valeur inconnue. Jamais zéro.
--   day = jour local 'AAAA-MM-JJ', time = heure locale 'HH:MM', *_at = horodatage UTC.
--   Aucun total n'est stocké : les vues les calculent.
--   La clé API n'est pas ici : elle vit dans le trousseau iOS.
--   « étape » = première étape qui se sert de la table.

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA user_version = 1;

-- ---------------------------------------------------------------- Aliments

-- étape 1. Ciqual entière, produits déjà scannés, aliments personnels.
CREATE TABLE food (
  id            INTEGER PRIMARY KEY,
  source        TEXT NOT NULL CHECK (source IN ('ciqual', 'off', 'personal')),
  source_code   TEXT,                       -- alim_code ou code-barres normalisé ; NULL : aliment personnel sans code
  name          TEXT NOT NULL CHECK (name <> ''),
  brand         TEXT,
  food_group    TEXT,                       -- groupe Ciqual, sert au tri de la recherche
  food_subgroup TEXT,                       -- 'tubercules', 'legumineuses', 'oeufs'
  basis         TEXT NOT NULL DEFAULT 'g' CHECK (basis IN ('g', 'ml', 'piece')),  -- valeurs pour 100 g, 100 ml ou 1 pièce
  kcal          REAL CHECK (kcal    >= 0),
  protein       REAL CHECK (protein >= 0),
  carbs         REAL CHECK (carbs   >= 0),  -- hors fibres, comme sur une étiquette française
  fat           REAL CHECK (fat     >= 0),
  fiber         REAL CHECK (fiber   >= 0),
  sugars        REAL CHECK (sugars  >= 0),
  salt          REAL CHECK (salt    >= 0),
  quality_note  TEXT,                       -- anomalie trouvée par les contrôles : badge « valeurs douteuses »
  is_favorite   INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (source, source_code)
) STRICT;

-- étape 1. Mesures de ménage propres à un aliment : 1 tomate = 120 g.
CREATE TABLE food_unit (
  food_id  INTEGER NOT NULL REFERENCES food (id) ON DELETE CASCADE,
  label    TEXT NOT NULL CHECK (label <> ''),
  kind     TEXT NOT NULL CHECK (kind IN ('piece', 'tranche', 'cuillere_a_soupe', 'cuillere_a_cafe',
                                         'verre', 'bol', 'poignee', 'autre')),  -- mêmes mots que le contrat d'analyse
  amount   REAL NOT NULL CHECK (amount > 0),  -- en g, ml ou pièces, selon food.basis
  position INTEGER NOT NULL DEFAULT 0,        -- la plus petite est proposée d'abord ; ordre de unites.csv
  origin   TEXT NOT NULL CHECK (origin IN ('reference', 'package', 'user')),    -- une mise à jour de la base ne touche pas 'user'
  PRIMARY KEY (food_id, label)
) STRICT, WITHOUT ROWID;

-- étape 3. Corrections de l'utilisateur sur une fiche. Survivent aux mises à jour ; effacer la ligne annule.
CREATE TABLE food_correction (
  food_id      INTEGER NOT NULL REFERENCES food (id) ON DELETE CASCADE,
  field        TEXT NOT NULL CHECK (field IN ('kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugars', 'salt')),
  value        REAL NOT NULL CHECK (value >= 0),
  corrected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (food_id, field)
) STRICT, WITHOUT ROWID;

-- étape 4. Aliment choisi par l'utilisateur à la place de celui de l'IA. Prioritaire la fois suivante.
CREATE TABLE food_match (
  name_key TEXT NOT NULL,                   -- nom donné par l'IA, normalisé comme pour la recherche
  state    TEXT NOT NULL,                   -- état donné par l'IA
  brand    TEXT NOT NULL DEFAULT '',
  food_id  INTEGER NOT NULL REFERENCES food (id) ON DELETE CASCADE,
  PRIMARY KEY (name_key, state, brand)
) STRICT, WITHOUT ROWID;

-- La fiche à utiliser partout : valeurs d'origine, corrections par-dessus.
-- Sous-requêtes et non GROUP BY : un filtre sur le code-barres passe alors par l'index.
CREATE VIEW food_current AS
SELECT f.id, f.source, f.source_code, f.name, f.brand, f.food_group, f.food_subgroup, f.basis,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'kcal'),   f.kcal)    AS kcal,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'protein'), f.protein) AS protein,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'carbs'),  f.carbs)   AS carbs,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'fat'),    f.fat)     AS fat,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'fiber'),  f.fiber)   AS fiber,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'sugars'), f.sugars)  AS sugars,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'salt'),   f.salt)    AS salt,
       f.quality_note, f.is_favorite,
       (SELECT COUNT(*) FROM food_correction WHERE food_id = f.id) AS corrections
FROM food f;

-- ----------------------------------------------------------------- Journal

-- étape 1. Une carte du journal. Sans aucune ligne = analyse en attente.
CREATE TABLE entry (
  id           INTEGER PRIMARY KEY,
  day          TEXT NOT NULL CHECK (day IS date(day)),
  time         TEXT NOT NULL CHECK (time IS strftime('%H:%M', time)),
  meal         TEXT NOT NULL CHECK (meal IN ('breakfast', 'lunch', 'snack', 'dinner')),
  name         TEXT NOT NULL DEFAULT '',    -- vide : nom tiré des trois premières lignes
  portions     REAL NOT NULL DEFAULT 1 CHECK (portions > 0),                    -- valeur exacte, arrondie à l'écran seulement
  needs_review INTEGER NOT NULL DEFAULT 0 CHECK (needs_review IN (0, 1)),       -- 1 = « ≈ », quantités de l'IA pas encore relues
  photo_file   TEXT,                        -- nom de fichier seul : le dossier de l'appli change de chemin
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;
CREATE INDEX entry_by_day ON entry (day, time);

-- étape 1. Un aliment et sa quantité, pour UNE portion de l'entrée. Valeurs figées à la création.
CREATE TABLE entry_line (
  id          INTEGER PRIMARY KEY,
  entry_id    INTEGER NOT NULL REFERENCES entry (id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  food_id     INTEGER REFERENCES food (id) ON DELETE SET NULL,                  -- lien de confort : la ligne se suffit
  barcode     TEXT,                         -- produit pas encore trouvé : la file des produits à chercher
  name        TEXT NOT NULL,
  quantity    REAL NOT NULL CHECK (quantity > 0),
  unit_label  TEXT NOT NULL DEFAULT 'g',
  unit_amount REAL NOT NULL DEFAULT 1 CHECK (unit_amount > 0),                  -- g, ml ou pièces dans une unité
  basis       TEXT NOT NULL DEFAULT 'g' CHECK (basis IN ('g', 'ml', 'piece')),
  kcal REAL, protein REAL, carbs REAL, fat REAL, fiber REAL, sugars REAL, salt REAL,   -- figées, pour 100 g, 100 ml ou 1 pièce
  origin      TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'given', 'seen', 'assumed')),
                                            -- 'user' : saisie ou modifiée à la main, une correction par texte ne la change pas seule
  factor      REAL GENERATED ALWAYS AS (quantity * unit_amount / CASE basis WHEN 'piece' THEN 1.0 ELSE 100.0 END) VIRTUAL
) STRICT;
CREATE INDEX entry_line_by_entry ON entry_line (entry_id, position);
CREATE INDEX entry_line_by_food  ON entry_line (food_id);                       -- récents, dernière quantité
CREATE INDEX entry_line_to_find  ON entry_line (barcode) WHERE barcode IS NOT NULL AND kcal IS NULL;

-- étape 4. File d'attente des analyses, puis archive de la réponse brute : on recalcule sans rappeler l'IA.
--   waiting → running → answered → done. Au lancement : 'running' depuis plus de 2 min redevient 'waiting' ;
--   'answered' (réponse reçue, lignes pas encore créées ou différences pas encore acceptées) reprend sans nouvel appel.
CREATE TABLE analysis (
  id               INTEGER PRIMARY KEY,
  entry_id         INTEGER NOT NULL REFERENCES entry (id) ON DELETE CASCADE,
  kind             TEXT NOT NULL CHECK (kind IN ('photo', 'text', 'correction')),   -- la photo est celle de l'entrée
  input_text       TEXT NOT NULL DEFAULT '',
  state            TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'running', 'answered', 'done', 'failed', 'cancelled')),
  attempts         INTEGER NOT NULL DEFAULT 0,
  started_at       TEXT,
  next_try_at      TEXT,
  error            TEXT,
  model            TEXT,
  contract_version INTEGER,
  response         TEXT CHECK (response IS NULL OR json_valid(response)),
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;
CREATE UNIQUE INDEX analysis_one_open ON analysis (entry_id) WHERE state IN ('waiting', 'running', 'answered');
CREATE INDEX analysis_queue ON analysis (next_try_at) WHERE state = 'waiting';

-- Total d'une entrée = portions × somme des lignes. *_unknown > 0 : afficher « au moins ».
CREATE VIEW entry_total AS
SELECT e.id AS entry_id, e.day, e.time, e.meal, e.name, e.portions, e.needs_review,
       COUNT(l.id)                            AS lines,          -- 0 : analyse en attente
       e.portions * TOTAL(l.factor * l.kcal)    AS kcal,
       e.portions * TOTAL(l.factor * l.protein) AS protein,
       e.portions * TOTAL(l.factor * l.carbs)   AS carbs,
       e.portions * TOTAL(l.factor * l.fat)     AS fat,
       e.portions * TOTAL(l.factor * l.fiber)   AS fiber,
       e.portions * TOTAL(l.factor * l.sugars)  AS sugars,
       e.portions * TOTAL(l.factor * l.salt)    AS salt,
       COUNT(l.id) - COUNT(l.kcal)            AS kcal_unknown,   -- lignes « à compléter »
       COUNT(l.id) - COUNT(l.protein)         AS protein_unknown,
       COUNT(l.id) - COUNT(l.carbs)           AS carbs_unknown,
       COUNT(l.id) - COUNT(l.fat)             AS fat_unknown,
       COUNT(l.id) - COUNT(l.fiber)           AS fiber_unknown,
       COUNT(l.id) - COUNT(l.sugars)          AS sugars_unknown,
       COUNT(l.id) - COUNT(l.salt)            AS salt_unknown
FROM entry e LEFT JOIN entry_line l ON l.entry_id = e.id
GROUP BY e.id, e.day;                       -- e.day ici : un filtre sur le jour passe alors par l'index

-- Même calcul par jour, écrit sur les tables et non sur entry_total : un filtre sur le jour lit ce jour seul.
CREATE VIEW day_total AS
SELECT e.day,
       COUNT(DISTINCT e.id)                                AS entries,
       COUNT(DISTINCT CASE WHEN l.id IS NULL THEN e.id END) AS pending,   -- analyses en attente
       TOTAL(e.portions * l.factor * l.kcal)    AS kcal,
       TOTAL(e.portions * l.factor * l.protein) AS protein,
       TOTAL(e.portions * l.factor * l.carbs)   AS carbs,
       TOTAL(e.portions * l.factor * l.fat)     AS fat,
       TOTAL(e.portions * l.factor * l.fiber)   AS fiber,
       TOTAL(e.portions * l.factor * l.sugars)  AS sugars,
       TOTAL(e.portions * l.factor * l.salt)    AS salt,
       COUNT(l.id) - COUNT(l.kcal)            AS kcal_unknown,
       COUNT(l.id) - COUNT(l.protein)         AS protein_unknown,
       COUNT(l.id) - COUNT(l.carbs)           AS carbs_unknown,
       COUNT(l.id) - COUNT(l.fat)             AS fat_unknown,
       COUNT(l.id) - COUNT(l.fiber)           AS fiber_unknown,
       COUNT(l.id) - COUNT(l.sugars)          AS sugars_unknown,
       COUNT(l.id) - COUNT(l.salt)            AS salt_unknown
FROM entry e LEFT JOIN entry_line l ON l.entry_id = e.id
GROUP BY e.day;

-- ----------------------------------------------------------------- Recettes

-- étape 6. Un repas enregistré est une recette d'une portion.
CREATE TABLE recipe (
  id             INTEGER PRIMARY KEY,
  name           TEXT NOT NULL CHECK (name <> ''),
  yield_portions REAL NOT NULL DEFAULT 1 CHECK (yield_portions > 0),
  cooked_weight  REAL CHECK (cooked_weight > 0),                                -- g, plat fini ; NULL : pas pesé
  photo_file     TEXT,
  is_favorite    INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
  last_used_at   TEXT,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;

-- étape 6. Quantités pour TOUTE la recette. Noter = diviser par yield_portions, puis relire les valeurs.
CREATE TABLE recipe_line (
  id          INTEGER PRIMARY KEY,
  recipe_id   INTEGER NOT NULL REFERENCES recipe (id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  food_id     INTEGER REFERENCES food (id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  quantity    REAL NOT NULL CHECK (quantity > 0),
  unit_label  TEXT NOT NULL DEFAULT 'g',
  unit_amount REAL NOT NULL DEFAULT 1 CHECK (unit_amount > 0),
  basis       TEXT NOT NULL DEFAULT 'g' CHECK (basis IN ('g', 'ml', 'piece')),
  kcal REAL, protein REAL, carbs REAL, fat REAL, fiber REAL, sugars REAL, salt REAL,
  factor      REAL GENERATED ALWAYS AS (quantity * unit_amount / CASE basis WHEN 'piece' THEN 1.0 ELSE 100.0 END) VIRTUAL
) STRICT;
CREATE INDEX recipe_line_by_recipe ON recipe_line (recipe_id, position);

-- ------------------------------------------------------------------ Cibles

-- étape 1 (un seul, « Mes cibles »), puis étape 5 (plusieurs). Le setup actif est celui de la dernière target_period.
CREATE TABLE setup (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (name <> ''),
  goal       TEXT CHECK (goal IN ('cut-aggressive', 'cut', 'recomp-deficit', 'recomp', 'maintenance', 'lean-bulk')),
  kcal       INTEGER NOT NULL CHECK (kcal    >  0),
  protein    INTEGER NOT NULL CHECK (protein >= 0),
  carbs      INTEGER NOT NULL CHECK (carbs   >= 0),
  fat        INTEGER NOT NULL CHECK (fat     >= 0),
  sport_mode TEXT NOT NULL DEFAULT 'included' CHECK (sport_mode IN ('included', 'daily')),  -- « Ma cible contient déjà mon sport »
  delta      REAL NOT NULL DEFAULT 0 CHECK (delta BETWEEN -0.5 AND 0.5),        -- écart de l'objectif ; 0 si saisi à la main
  origin     TEXT NOT NULL DEFAULT 'manual' CHECK (origin IN ('manual', 'estimated', 'adjusted')),
  estimate   TEXT CHECK (estimate IS NULL OR json_valid(estimate)),             -- trace : date, poids, bmr, nap, dej, g/kg, plancher
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (abs(kcal - (4 * protein + 9 * fat + 4 * carbs)) <= 2)
) STRICT;

-- étape 1. Tout ce qui fixe le budget d'un jour, figé. Cible du jour J = dernière ligne avec from_day <= J.
-- Changer de setup, ses nombres ou le report écrit (ou remplace) la ligne d'aujourd'hui. Jamais une ligne passée.
CREATE TABLE target_period (
  from_day     TEXT PRIMARY KEY CHECK (from_day IS date(from_day)),
  setup_id     INTEGER REFERENCES setup (id) ON DELETE SET NULL,
  setup_name   TEXT NOT NULL,
  kcal         INTEGER NOT NULL CHECK (kcal    >  0),
  protein      INTEGER NOT NULL CHECK (protein >= 0),
  carbs        INTEGER NOT NULL CHECK (carbs   >= 0),
  fat          INTEGER NOT NULL CHECK (fat     >= 0),
  sport_mode   TEXT NOT NULL DEFAULT 'included' CHECK (sport_mode IN ('included', 'daily')),
  delta        REAL NOT NULL DEFAULT 0,
  rollover_cap INTEGER NOT NULL DEFAULT 0 CHECK (rollover_cap >= 0),            -- report : 0 = désactivé
  CHECK (abs(kcal - (4 * protein + 9 * fat + 4 * carbs)) <= 2)
) STRICT;

-- ------------------------------------------------------ Corps, sport, eau

-- étape 5. Le poids sert à l'estimation ; la courbe arrive au étape 8.
CREATE TABLE weighing (
  day TEXT PRIMARY KEY CHECK (day IS date(day)),
  kg  REAL NOT NULL CHECK (kg BETWEEN 30 AND 300)
) STRICT;

-- étape 8. La table des activités reste un fichier de l'appli ; la séance garde ses valeurs figées.
CREATE TABLE workout (
  id          INTEGER PRIMARY KEY,
  day         TEXT NOT NULL CHECK (day IS date(day)),
  time        TEXT NOT NULL CHECK (time IS strftime('%H:%M', time)),
  activity_id TEXT,                         -- NULL : calories saisies à la main
  name        TEXT NOT NULL,
  minutes     REAL CHECK (minutes > 0),
  met         REAL CHECK (met > 0),
  net_kcal    REAL NOT NULL CHECK (net_kcal >= 0),                              -- bmr / 24 × heures × (met − 1,4), figé
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;
CREATE INDEX workout_by_day ON workout (day);

-- étape 8.
CREATE TABLE water (
  day TEXT PRIMARY KEY CHECK (day IS date(day)),
  ml  INTEGER NOT NULL CHECK (ml >= 0)
) STRICT;

-- ----------------------------------------------------------- État de l'appli

-- étape 1. Réglages et brouillons, en JSON.
--   body, week, display, ai.model, ciqual.version : réglages
--   draft.search, draft.food, draft.recipe, draft.estimator : saisie en cours, effacée à la validation
CREATE TABLE app_state (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL CHECK (json_valid(value)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT, WITHOUT ROWID;
`;
