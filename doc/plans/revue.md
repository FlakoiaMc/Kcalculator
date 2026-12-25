# Étape 10 : la revue de l'utilisateur

Le 25 décembre 2026, l'utilisateur a essayé l'appli et demandé ce qui suit, en trois messages. Ce document l'emporte sur le PRD et sur `visuel.md` jusqu'à leur mise à jour.

## Ce qu'il a dit, et ce qu'on en fait

| Demande | Décision |
|---|---|
| « Je ne vais pas ajouter le truc sport, ni ajouter d'activité » | On ne note plus de séance. Le sport reste dans l'estimation (semaine type), qui règle la cible |
| « La série, ça m'intéresse pas » | Plus de pastille, plus de carte, plus de compte des jours d'affilée |
| « Les jalons, ça m'intéresse pas non plus » | Plus de jalon nulle part |
| « Synchroniser le poids avec ma Whoop ou ma santé Apple », puis « j'ajouterai le poids à la main » | À la main (S1). Une appli web ne lit pas Apple Santé, et l'API de Whoop exige un serveur |
| « Étiquette, lue par Claude » | C'est le cas (I15). Sans clé ou sans réseau, on la remplit à la main |
| « Le code-barres, lu par une API normale » | C'est le cas : Open Food Facts, sans Claude (P1 à P3) |
| « Décrire : je l'écris à la main ou j'utilise Siri, et on peut améliorer la dictée avec Claude ou non » | Une option (I17). Sans Claude, l'appli lit la phrase elle-même (A16) |
| « La photo, ça passe forcément par Claude » | Appareil photo et photothèque : toujours Claude. Sans clé, l'appli le dit et mène à Réglages |
| « Un contenu structuré d'aliments et de quantités, vérifié, sous le nom du plat ; les calories, c'est l'appli » | Une seconde lecture vérifie chaque photo (I18). L'appli seule calcule |
| « Tu peux enlever aussi les photos de progression » | Plus de carte, plus d'écran, plus d'images |
| « Retire la partie eau aussi » | Plus de verre d'eau dans l'ajout, plus de page « Sport et eau » |
| « Voir combien on a payé sur les derniers jours, avec un graphe » | Dépense par jour, comptée à chaque réponse (I19) |
| « Le reste, c'est pas trop mal » | L'habillage ne change pas |

## Règles retirées

J29 (série sur l'accueil), S5 (série), S6 et S7 (séances), S9 (eau), S11 (jalons), S12 (photos de progression), C20 (sport compris ou non : il l'est toujours). La base garde ses tables `workout` et `water` et leurs colonnes, sans s'en
servir : son schéma est une référence.

## Règles nouvelles

- **J25** (change) L'accueil a deux pages, à balayer ou par le bouton à points : calories et macros ; fibres, sucres, sel et score du jour. Le poids se note depuis Progrès, en trois gestes.
- **A16** Sans Claude, « Décrire » lit la phrase sur l'iPhone, sans réseau : « 2 œufs, 150 g de riz et une tomate » donne trois lignes. Elle reconnaît nombres, fractions, unités et mesures, avec
  ou sans ponctuation, comme une dictée. Chaque aliment est le premier résultat de la recherche (A8) ; une quantité tue prend la mesure habituelle. L'entrée est marquée « ≈ ». Un aliment introuvable
  reste une ligne à compléter (I11).
- **I17** « Améliorer avec Claude », dans « Décrire » et dans Réglages, allumé par défaut. Éteint, sans clé ou sans réseau, la phrase se lit sur l'iPhone (A16) et rien ne part. Une photo et une
  étiquette passent toujours par Claude.
- **I18** Une seconde lecture vérifie chaque photo : Claude revoit l'image avec la liste numérotée de la première lecture et l'aliment retenu dans la base, puis rend la liste corrigée, dans le même
  schéma, donc sans calories. Si elle échoue, la première lecture sert. Une option la coupe : deux lectures coûtent deux fois plus.
- **I19** Chaque réponse de Claude compte ses jetons ; l'appli en garde le prix, au tarif du jour, dans `ai_call`. Réglages montre la dépense par jour sur 7, 30 ou 90 jours, le total et le nombre
  d'appels. La facture d'Anthropic fait foi. Un modèle au tarif inconnu donne « ? », jamais zéro.

## Fondations déjà posées

- `src/db/migrate.ts` : version 2, table `ai_call` et colonne `analysis.checked`.
- `src/ai/client.ts` : usage `check`, effort et délai par usage, Opus 5.6 au choix, `trackSpending`.
- `src/ai/options.ts` : `aiUseFrom(await readState(db, AI_USE))` rend `{ text, check }`.
- `src/ai/check.ts`, `src/ui/spending.ts` : ébauches branchées, à remplir.
