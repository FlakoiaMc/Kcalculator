# Remplir les tables de recettes (R9)

La bibliothèque de TheMealDB est en anglais, sans portions ni durées. Ces deux tables la rendent lisible : ce qui n'y est pas ne s'affiche pas. Elles sont pleines ; les lots servent si la bibliothèque grandit.

## Son lot

Un lot fait cent lignes, dans l'ordre alphabétique des clés ou des identifiants. Écris le tien dans son propre fichier, avec le même en-tête : `data/ingredients-3.csv`, `data/recettes-5.csv`. Tout ce qu'il faut savoir est dans `.cache/mealdb/ingredients.tsv` et `recettes.tsv`, une ligne par ligne à écrire, numéro du lot en tête. `npm run recettes` les refait.

|Commande|Ce qu'elle dit|
|---|---|
|`npm run recettes -- ingredients 3`|Chaque quantité du lot et les grammes lus, puis ce qui reste à corriger|
|`npm run recettes -- recettes 5`|Poids, calories et macros d'une part, puis ce qui reste à corriger|
|`node scripts/recettes/aliment.ts aubergine cuite`|Dix aliments Ciqual, leur code et leurs valeurs|
|`npm run recettes`|Tout, et écrit `public/recettes.json`|

Un lot est fini quand la commande dit « Tout est bon », et que tu as relu les grammes : une quantité lue n'est pas toujours une quantité juste.

Pour assembler : recopier les lignes de chaque lot, sans leur en-tête, dans `ingredients.csv` ou `recettes.csv`, triées par clé ou par identifiant, effacer les fichiers des lots, puis `npm run recettes`.

## ingredients.csv

`cle;nom;base;cru;servi;ml;piece;mesures;placard;saison;fodmap`

- **cle** : recopiée d'`ingredients.tsv`. **nom** : en français, comme sur une liste de courses. **base** : l'aliment au singulier, sans la coupe ni la marque : « chicken thighs » et « chicken breast » sont « poulet ».
- **ml** : grammes d'un ml, tel qu'on le verse : eau 1, huile 0.92, farine 0.53, sucre 0.85, herbe hachée 0.2. **piece** : grammes d'une pièce, sans peau ni noyau. Un point pour les décimales, jamais une virgule.
- **mesures** : `mot=grammes`, séparés d'une virgule, le mot anglais au singulier : `tin=400,slice=20`. Boîte, botte, poignée, tranche, brin ou jus n'ont pas de valeur d'office : `bunch=30`, `handful=15`, `juice=45`, `zest=3`. Tout autre mot peut en avoir une, `small=80,large=180`, `chopped=10`, `steamed=300` ; sinon la quantité se compte en pièces, une seule s'il n'y a pas de nombre : « Ground » pour du piment ferait un piment entier.
- Trois mots à connaître : `vide`, pour une quantité absente ; `frying`, ce que toute la recette boit de sa friture ; `serve`, l'accompagnement.
- D'office : une pincée ou un trait, 0,5 g ; « to taste », « to serve », « garnish », « topping », 1 g. C'est trop peu pour du riz ou du pain servi à côté : donne-leur `serve=300`, le poids cru pour toute la recette.
- **placard** : 1 pour ce qu'on a toujours, sel, huile, farine, épices sèches. Sinon 0.
- **saison** : le nom exact de `doc/specs/v2/reference/saisons.json`, pour un fruit ou un légume frais seulement. Vide pour une conserve, un surgelé, un sec, un jus, une herbe, l'ail, l'oignon et les agrumes.
- **fodmap** : le nom exact de `doc/specs/v2/reference/fodmap.csv`. Vide si l'aliment n'y est pas : il est alors refusé en strict. Un mélange qui contient de l'ail ou de l'oignon prend leur nom ; celui qui peut en contenir sans le dire reste vide. Vide aussi pour une feuille de pâte, filo ou brick : `echanges.csv` la remplacerait par de la farine.

### Choisir `cru` et `servi`

- `cru` : l'aliment tel que la recette le pèse. `servi` : le même, tel qu'on le mange. Le poids passe de l'un à l'autre à calories égales : riz, pâtes et légumes secs vont du sec au cuit, une viande du morceau cru au même morceau cuit.
- Le même code deux fois quand rien ne cuit, quand Ciqual n'a pas la paire, et pour ce qui se fond dans le plat : œuf, huile, beurre, lait, farine, sucre, conserve, épice.
- Les protéines et les lipides doivent suivre aussi : prends la fiche cuite qui a autant de protéines que la crue pour 100 kcal. Le bœuf 6231 → 6271 les garde ; 6240 → 6241 en inventait 15 g pour 100 g de viande.
- Une viande toujours pesée avec ses os prend un `cru` plus maigre : ailes de poulet, travers de porc, queue de bœuf. Un vin mijoté prend deux fois 5217, « vin cuisiné (alcool évaporé) ».
- `servi` sans matière grasse ajoutée : l'huile de la recette compte déjà.
- Une fiche sans calories est refusée. Préfère une fiche dont P, G et L sont connus, et « aliment moyen » s'il existe.

## recettes.csv

`id;titre;portions;minutes;genre`

- **titre** : en français, court, le nom d'origine s'il est connu ainsi. Peu connu, il se dit aussi en français : « Rosół, bouillon de poulet polonais ». Deux recettes n'ont pas le même titre.
- **portions** : ce que disent les étapes, sinon le poids cru divisé par une part habituelle : 400 à 450 g pour un plat, 350 g pour une soupe, 120 g pour un dessert, 70 g pour un pain, 30 g pour une sauce.
- **minutes** : préparation, cuisson et le plus court repos demandé, sauf s'il dure une nuit. Vide si rien ne permet de le dire.
- **genre** : plat, entrée, soupe, salade, accompagnement, petit-déjeuner, dessert, pain, sauce, boisson.
- Une part fait de 80 à 1 300 kcal, et de 0,3 à 6 kcal par gramme. Une sauce ou une boisson n'a que le plafond de 1 300 kcal. Hors de là, revois les portions, puis les grammes des ingrédients.
- Une recette qu'on écarte n'a pas de ligne : son numéro et sa raison vont en commentaire, à la fin du fichier. Écarte celle dont la part serait fausse de plus d'un quart sans que la table y puisse rien : friture comptée entière, eau de cuisson jetée, riz déjà cuit, ingrédient principal absent. Écarte aussi celle dont les étapes demandent un ail, un oignon, une échalote ou un poireau que sa liste d'ingrédients oublie : sa version low FODMAP serait fausse. La commande la refuse tant qu'elle a sa ligne.
