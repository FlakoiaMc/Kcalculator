# Vérifications faites en avance

Ce que les services répondent vraiment, relevé le 24 décembre 2026. À lire avant l'étape concernée ; chaque point qui change le
PRD va dans les écarts de `PROGRESS.md`.

## Étape 3 : recherche par nom d'Open Food Facts

- `countries_tags:"en:france"` rend HTTP 400 : « Search field 'countries_tags' not found in index config ».
- `countries:"en:france"` marche (« skyr » : 1 171 réponses au lieu de 1 466). C'est le filtre à écrire dans `q`.
- Réponse lisible depuis une page web : l'en-tête CORS reprend l'origine.
- `brands` revient en tableau, chaque marque précédée de `xx:` (« xx:Siggi's ») : retire ce préfixe. Il peut manquer.
- Lecture d'un code en v3.6 : `nutrition.aggregated_set.nutrients` est là, CORS `*`.

## Étape 4 : API Claude

Vérifié sans clé : la préparation CORS passe pour `POST /v1/messages` et `GET /v1/models`, les en-têtes de réponse sont lisibles
(`access-control-expose-headers: *`), une clé fausse donne 401 `authentication_error` avec `x-should-retry: false`.
Le reste vient de la documentation. Le corps du PRD est valide pour les deux modèles, et les trois schémas respectent ses règles.

| Réponse | Sens | Suite |
|---|---|---|
| 400, message commençant par « You have reached your specified API usage limits » ou « … specified workspace API usage limits » | Plafond fixé par l'utilisateur, atteint. Absent du tableau du PRD | « Crédit épuisé ou plafond atteint » |
| Tout statut, message contenant « credit balance is too low » | Crédit épuisé | Idem |
| 429 avec `error.details.error_code` = `enforced_spend_limit_reached` | Plafond du palier, sans `retry-after` | Idem |
| 402 | Facturation | Idem |
| 429 avec `error_code` = `schema_compilation_rate_limit_exceeded` | Le schéma attend d'être compilé | Relance, même sans `retry-after` |
| 401, message commençant par « CORS requests are not allowed » | L'organisation interdit les appels depuis une page web : la clé est bonne | Dis-le, pas « Clé refusée » |
| 400, message commençant par « This API key is not scoped to a workspace » | Clé créée pour toute l'organisation | Demande une clé créée pour un espace de travail |
| 408, 409, 500, 503, 504, 529 | Passager | Comme « 429, 500, 529 » du PRD |
| En-tête `x-should-retry: false` | Ne pas relancer | Passe avant le statut |

- `stop_reason` : ne lis le JSON que sur `end_turn`. Autres valeurs possibles, traitées comme un échec : `model_context_window_exceeded`,
  `stop_sequence`, `tool_use`, `pause_turn`.
- Un bloc `thinking` au texte vide peut précéder la réponse. Le raisonnement compte dans `max_tokens`.
- Haiku 5.5 peut changer la casse d'une valeur d'`enum` : ramène-la en minuscules avant de contrôler.
- Vérifier une clé : un vrai message d'un mot, Haiku 5.5, `max_tokens: 1`, sans `output_config`. Il contrôle aussi le crédit et le
  plafond, pour moins de 0,00001 $. Tout HTTP 200 vaut succès.
- Plafond de dépense : il se fixe pour l'organisation ou un espace de travail, pas par clé, sur
  https://platform.claude.com/spending/spend-limits. Clés : https://platform.claude.com/keys/api-keys, préfixe `sk-ant-` ;
  `sk-ant-admin` ne peut pas appeler Claude.
- Conservation : écris « jusqu'à 30 jours, davantage si un contrôle de sécurité la signale », et « sans entraînement sauf accord ».
- Coût calculé : photo de 1 344 × 1 008, 1 728 jetons, environ 0,015 $ ; phrase, environ 0,0006 $.

## Étape 8 : MET 2024 (S8)

Les 19 valeurs du tableau de la partie 13 ont été relues dans le PDF du Compendium 2024, code par code : toutes concordent.
Elles peuvent être adoptées en une fois.

## Étape 7 : export CSV d'Open Food Facts

Relevé sur les 6 premiers Mo de l'export (16 304 lignes, dont 1 162 vendues en France et 1 004 gardées par le filtre du PRD).

- Les noms attendus sont sur la première ligne, 211 colonnes : pas besoin du Parquet. L'adresse redirige vers S3 et accepte les
  lectures partielles (`Range`) : `fetch` suit la redirection.
- Manquent : la base (100 g ou 100 ml), l'unité de `product_quantity` et `product_name_fr`. La base se déduit de l'unité lue dans
  `quantity`, sinon dans `serving_size` (ml, cl, l : 100 ml), sinon d'une catégorie de boissons ; à défaut, 100 g.
- Les codes à 8 chiffres arrivent tels quels (« 00018166 »), les autres sur 13. `brands` peut contenir plusieurs marques.
- Certains nombres sont des calculs (« 566.666666666667 ») : arrondis avant d'écrire, sinon le fichier grossit pour rien.
- Des lignes n'ont pas le bon nombre de colonnes : écarte-les et compte-les. Les guillemets ne protègent rien, c'est du texte.

L'export entier, lu le 24 décembre 2026 : 1,5 Go compressé (0,9 dans le PRD), lu en 83 s par Node, en flux.

- 4 982 695 lignes. `readline` en coupe 2 de travers, car des noms contiennent U+2028 : découpe sur « \n » seul. 1 310 268 produits vendus en France, 909 098 avec un nom, les
  calories et les trois macros.
- Le 50 000e plus scanné a été vu par 8 personnes, le 100 000e par 3 : 50 000 couvrent bien les produits courants.
- Plus de la moitié n'ont d'unité ni dans `quantity` ni dans `serving_size` : la base se déduit alors des catégories (50 899 boissons).

## Étape 2 : actions GitHub

Dernières versions : `actions/checkout@v7`, `actions/setup-node@v7`, `actions/configure-pages@v6`,
`actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`.
