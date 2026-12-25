/** Produit par « npm run schema » depuis doc/specs/v2/reference/migration-3.sql. Ne pas modifier à la main. */
export const MIGRATION_3 = `-- Migration 3 (D14), à ajouter à MIGRATIONS dans src/db/migrate.ts : { to: 3, sql }. Une vieille sauvegarde s'importe toujours.

-- Étape 12. L'emballage décomposé (P13) : parts de 0 à 1, dans l'ordre des lignes. Calculé une fois, rejoué sans réseau.
CREATE TABLE food_part (
  food_id  INTEGER NOT NULL REFERENCES food (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  part_id  INTEGER NOT NULL REFERENCES food (id) ON DELETE CASCADE,
  share    REAL NOT NULL CHECK (share > 0 AND share <= 1),
  PRIMARY KEY (food_id, position)
) STRICT, WITHOUT ROWID;
ALTER TABLE food ADD COLUMN parts_at TEXT;               -- quand la liste d'ingrédients a été lue ; NULL : jamais
ALTER TABLE food ADD COLUMN is_dish INTEGER NOT NULL DEFAULT 0 CHECK (is_dish IN (0, 1));  -- rangé dans « plats préparés »
-- Une ligne née d'un emballage le retient : pour revenir à son étiquette sans toucher aux autres lignes (P14).
ALTER TABLE entry_line ADD COLUMN from_food_id INTEGER REFERENCES food (id) ON DELETE SET NULL;
-- La recette qui a nommé l'entrée, pour sa photo : 'mealdb:53006', 'recipe:12' (R4, J27).
ALTER TABLE entry ADD COLUMN from_recipe TEXT;
-- Ce que la cuisson a fait perdre à une portion, quand la recette a été pesée cuite (J37) ; négatif : elle a bu de l'eau.
ALTER TABLE entry ADD COLUMN loss_g REAL NOT NULL DEFAULT 0;

-- Étape 13. L'adresse de la photo d'un emballage (A19).
ALTER TABLE food ADD COLUMN image_url TEXT;

-- Étape 14. Une recette venue d'ailleurs, et les étoiles de la bibliothèque (R12, R13). Ses étapes et sa photo n'entrent pas dans la base (D16).
ALTER TABLE recipe ADD COLUMN source TEXT CHECK (source IN ('mealdb', 'link'));
ALTER TABLE recipe ADD COLUMN source_ref TEXT;           -- identifiant TheMealDB, ou adresse de la page
ALTER TABLE recipe ADD COLUMN minutes INTEGER CHECK (minutes > 0);
CREATE TABLE recipe_star (
  ref        TEXT PRIMARY KEY,                           -- 'mealdb:53006'
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT, WITHOUT ROWID;

-- Étape 16. Le frigo et les placards (F4, F5). key : la clé « base » de la table des ingrédients, sinon le nom normalisé.
CREATE TABLE stock (
  place   TEXT NOT NULL CHECK (place IN ('fridge', 'cupboard')),
  key     TEXT NOT NULL,
  name    TEXT NOT NULL CHECK (name <> ''),
  food_id INTEGER REFERENCES food (id) ON DELETE SET NULL,
  seen_on TEXT CHECK (seen_on IS date(seen_on)),
  PRIMARY KEY (place, key)
) STRICT, WITHOUT ROWID;

-- Étape 17. La famille d'un aliment (S17) : familles.mjs, à l'import de Ciqual, dans le pack, à la lecture d'un produit.
ALTER TABLE food ADD COLUMN family TEXT;

-- La vue des fiches gagne les colonnes lues à l'écran.
DROP VIEW food_current;
CREATE VIEW food_current AS
SELECT f.id, f.source, f.source_code, f.name, f.brand, f.food_group, f.food_subgroup, f.basis,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'kcal'),    f.kcal)    AS kcal,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'protein'), f.protein) AS protein,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'carbs'),   f.carbs)   AS carbs,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'fat'),     f.fat)     AS fat,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'fiber'),   f.fiber)   AS fiber,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'sugars'),  f.sugars)  AS sugars,
       COALESCE((SELECT value FROM food_correction WHERE food_id = f.id AND field = 'salt'),    f.salt)    AS salt,
       f.quality_note, f.is_favorite,
       (SELECT COUNT(*) FROM food_correction WHERE food_id = f.id) AS corrections,
       f.family, f.image_url, f.is_dish, f.parts_at
FROM food f;
`;
