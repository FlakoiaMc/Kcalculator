# KCalculator : PRD

Brief d'exécution pour Claude Code. 24 décembre 2026.

## 1. En bref

KCalculator reprend en français les fonctions utiles de Cal AI, pour un seul utilisateur. C'est une PWA : une page web installée sur l'écran d'accueil de l'iPhone, en plein écran, qui marche sans réseau, sans compte, ni serveur, ni App Store. On y note ce qu'on mange ; elle affiche ce qu'il reste pour la journée, et chaque entrée se compose de lignes ajustables : un aliment, une quantité. Les valeurs viennent de la table Ciqual 2025, embarquée, des produits d'Open Food Facts et des aliments créés à la main ; le calcul se fait sur l'iPhone. Une photo, une phrase ou un nom de recette passent par une IA qui rend des aliments et des grammes, jamais des calories. Les cibles se tapent à la main, se rangent en setups (sèche, maintien) ou sortent de l'Estimation, le calcul de la page KCalculator V1.

```mermaid
flowchart TD
  A["Recherche, récents, favoris"] --> L
  B["Code-barres"] --> L
  C["Photo, phrase, nom de recette"] --> D["IA : aliments et grammes"]
  D --> E["Base : quel aliment ?"]
  E --> L
  F["Copie, recette"] --> L
  L["Entrée : lignes × valeurs de la base"] --> M["Mangé du jour"]
  M --> R["Reste du jour"]
  S["Cible : à la main, setup ou estimation"] --> R
```

Huit étapes, construites d'une traite :

1. Une journée entière en français, sans réseau.
2. Installation, sauvegarde, mises à jour.
3. Codes-barres et produits.
4. Photo, phrase, étiquette.
5. Setups et estimation.
6. Recettes, favoris, copies.
7. Produits hors ligne : 50 000.
8. Poids, sport, eau, progrès.

L'utilisateur n'essaie l'appli qu'une fois, à la fin, avec la recette de la partie 17.

## 2. Comment travailler avec ce document

Construis les huit étapes d'une traite, sans attendre l'utilisateur entre elles.

- Lis tout, puis pose en une seule fois les questions qui bloquent vraiment. Sans réponse, prends les choix par défaut de la partie 18 et avance.
- À chaque étape : tests des calculs, code, essais dans le navigateur, captures d'écran que tu regardes. L'étape est finie quand `npm run verif` passe. Fais alors un commit et note dans `PROGRESS.md` ce qui est fait, ce qui reste et les écarts.
- Une étape résiste après trois tentatives : applique le repli de la partie 18, note-le, passe à la suivante. Ne laisse jamais l'appli cassée entre deux commits.
- Session coupée ou contexte plein : reprends à `PROGRESS.md`.
- La pile, le modèle de données, les formules et les contrats sont décidés. Une meilleure idée va dans `PROGRESS.md`, pas dans le code.
- Arrête-toi seulement si une règle est impossible ou en contredit une autre, si une action coûte de l'argent, ou s'il faut un compte, un mot de passe ou une clé : l'utilisateur les saisit lui-même.
- À la fin : mets en ligne, donne l'adresse, la recette de la partie 17 et la liste des écarts.

`reference/` est en lecture seule. Node suffit : les fichiers Python se lisent, ils ne s'installent pas.

|Fichier de `reference/`|Usage|Étapes|
|---|---|---|
|`schema.sql`|Base de l'iPhone, à exécuter telle quelle|1|
|`scenario-schema.py`|Règles de copie, cible, budget, report, recette, en requêtes exécutables : à rejouer en tests TypeScript|1 à 8|
|`base/recherche.mjs`|Recherche, à porter en TypeScript|1|
|`base/cas_recherche.json`|35 cas de recherche. Libellés en partie inventés : tests seulement|1|
|`base/corpus_reel_2025.json`|46 aliments réels : pour les écrans avant l'import, puis pour contrôler l'import|1|
|`base/unites.csv`|50 mesures de ménage|1|
|`base/controles.py`|Lecture des valeurs Ciqual, contrôles de cohérence|1, 3, 7|
|`base/test_recherche.py`|Lecture des XML par blocs, requêtes à relire sur la table entière|1|
|`base/recherche.py`, `base/corpus_memoire.tsv`|Original de la recherche et ses libellés pièges. Rien à embarquer|—|
|`ia/`|Consignes et schémas des trois appels à l'IA|4|
|`moteur/moteur-corrige.mjs`|Calcul de l'estimation, à porter en TypeScript|5, 8|
|`moteur/golden.json`|Dix cas de référence ; tables des objectifs, de la journée type et des 61 activités|5, 8|
|`kcalculator-v1.html`|Page V1 : textes d'aide et comparaison. Rien à embarquer|5|

## 3. Règles intangibles

Ces dix règles priment sur le reste du document.

1. L'IA nomme les aliments et estime des grammes, jamais des calories. Seule exception : les valeurs imprimées d'une étiquette, recopiées.
2. Mêmes lignes, même total : calcul local, en fonctions pures testées sur le PC.
3. Une valeur inconnue est NULL et s'affiche « ? », jamais zéro.
4. Aucun total n'est stocké ni forcé.
5. Un jour passé ne change que si l'utilisateur le modifie.
6. Sans réseau, aucun écran n'échoue : il dit ce qui manque et continue.
7. Rien à remplir avant de noter. Les gestes de la partie 6 sont des maximums.
8. SQLite est la seule source de vérité.
9. Seuls sortent de l'iPhone un code-barres ou un nom cherché, une photo ou une phrase à analyser.
10. Une étape à la fois, dans l'ordre : chacune laisse une appli qui marche.

## 4. Vocabulaire

Un mot, un sens : à gauche à l'écran, au milieu dans le code.

|À l'écran|Code|Sens|
|---|---|---|
|Entrée|`entry`|Une carte du journal : un jour, une heure, des lignes|
|Ligne|`entry_line`|Un aliment et sa quantité pour une portion, valeurs figées|
|Portions|`portions`|Multiplie les lignes d'une entrée|
|Aliment|`food`|Une fiche : valeurs pour 100 g, 100 ml ou 1 pièce. Un produit est un aliment avec code-barres|
|Mesure|`food_unit`|Équivalent propre à un aliment : 1 tomate = 120 g|
|Repas|`meal`|Petit-déjeuner, déjeuner, goûter ou dîner|
|Recette|`recipe`|Lignes réutilisables, pour n portions|
|Cible|`target`|Quatre nombres pour un jour : calories, protéines, glucides, lipides|
|Setup|`setup`|Des cibles nommées ; un seul est actif|
|Objectif|`goal`|L'un des six de la page V1 : un écart et des grammes par kilo|
|Estimation|`estimate`|Le calcul repris de la page V1 ; il propose une cible|
|Budget, reste|`budget`, `remaining`|Budget = cible + sport + report. Reste = budget − mangé|
|« ≈ »|`needs_review`|Quantités de l'IA pas encore relues|
|« ? », à compléter|`unknown`|Valeurs inconnues|
|En attente|`pending`|Entrée sans ligne : analyse pas encore faite|

## 5. Ce qu'on reprend de Cal AI

On garde ce qui sert un utilisateur seul. Ni la marque, ni les textes, ni les visuels de Cal AI n'entrent dans l'appli.

|Fonction de Cal AI|Décision|Dans KCalculator|Étape|
|---|---|---|---|
|Calories et macros restantes|Garder|Bascule reste ou mangé, J11|1|
|Journal du jour|Améliorer|Rangé par repas, J9|1|
|Bouton + unique|Améliorer|Une feuille pour tout, partie 6|1|
|Recherche|Adapter|Ciqual, hors ligne, fautes tolérées, A8|1|
|Aliments récents|Garder|« Déjà utilisés », A10|1|
|Plat à ingrédients|Améliorer|Chaque ligne porte ses macros, J1|1|
|Compteur de portions|Garder|Décimales acceptées, J3|1|
|Heure de l'entrée|Garder|Jour et repas aussi, J7|1|
|Noter à nouveau, supprimer|Garder|Avec annulation, J15 et J18|1|
|Aliment créé à la main|Adapter|Pour 100 g, 100 ml ou 1 pièce, A12|1|
|Cibles nutritionnelles|Améliorer|Quatre nombres liés, C1|1|
|Dictée|Adapter|Micro du clavier iOS, rien à coder|1|
|Clair ou sombre|Adapter|Suit iOS|1|
|Code-barres|Adapter|Produits français, gardés, P3|3|
|Produit introuvable|Améliorer|Ligne à compléter, P7 et P8|3|
|Photo du plat|Adapter|Grammes de l'IA, calories de la base, I5|4|
|Photothèque et flash|Garder|Appareil photo d'iOS, I5|4|
|Description, nom de recette|Adapter|« Détailler avec l'IA », I4|4|
|Carte en cours d'analyse|Améliorer|Attend sans réseau, reprend seule, I12|4|
|Correction par texte|Améliorer|Différences montrées avant, I14|4|
|Ingrédients cachés|Adapter|Lignes « supposées », I9|4|
|Étiquette nutritionnelle|Adapter|Étiquette française, sel, I15|4|
|Changer les calories d'un plat|Améliorer|Change les portions, J20|4|
|Toucher une macro|Adapter|Part de chaque ligne, J21|4|
|Génération des cibles|Améliorer|« Estimer mes calories », C9|5|
|Repas enregistrés, recettes|Améliorer|Portions et poids cuit, R1|6|
|Aliments enregistrés|Garder|Favoris, R6|6|
|Couleurs du bandeau|Adapter|Sans rouge, J24|8|
|Poids, courbe, poids visé, IMC|Garder|S1 et S2|8|
|Moyennes par période|Garder|7, 30 et 90 jours, S3|8|
|Brûlé contre mangé|Adapter|Mangé contre budget, S4|8|
|Série de jours|Garder|Sans badge, S5|8|
|Fibres, sucres, sodium|Adapter|Fibres, sucres, sel, J23|8|
|Séances, sport réintégré|Améliorer|61 activités, réglage par setup, S6 et C20|8|
|Report des calories|Garder|Éteint par défaut, C21|8|
|Eau|Garder|Trois raccourcis, S9|8|
|Sport décrit par un texte|Écarter|L'IA y donnerait des calories|—|
|Date estimée du poids visé|Écarter|Prédiction sans formule fiable|—|
|Score santé|Écarter|Note de l'IA, non reproductible|—|
|Badges, photos de progression, rapport PDF|Écarter|À confirmer, partie 18|—|
|Apple Santé, pas, widget, rappels, montre|Écarter|L'utilisateur n'en veut pas|—|
|Partage, groupes|Écarter|Un seul utilisateur|—|
|Long questionnaire d'entrée|Écarter|Quatre nombres suffisent|—|
|Compte, abonnement, parrainage|Écarter|Pas de serveur|—|

## 6. Écrans et gestes

Tout part de l'accueil : un grand chiffre, le journal, un bouton +.

Trois onglets : Accueil, Progrès, Réglages. Ajouter, Copier vers et Séance sont des feuilles ; les autres écrans se poussent. Toucher l'addition sous le grand chiffre ouvre Cibles.

L'anneau montre mangé ÷ budget. Macros dans l'ordre protéines, glucides, lipides, aux couleurs de la page V1 (`#ff6b00`, `#10b981`, `#fbbf24`), sur des barres et des points, jamais sur du texte. Police système, chiffres de largeur fixe.

Pour se tenir comme une appli sur iPhone :

- `display: standalone`, `viewport-fit=cover`, marges `env(safe-area-inset-*)`, `overscroll-behavior: none`. Icône `apple-touch-icon` de 180 pixels : un K `#ff6b00` sur `#09090b`.
- Champs en 16 px au moins, sinon Safari zoome. `inputmode="decimal"` pour les quantités. Le clavier s'ouvre dans le geste qui ouvre la feuille.
- Appui long et balayage en événements `pointer`, avec `-webkit-touch-callout: none` et `user-select: none`. Chaque action cachée existe aussi dans un menu visible.
- L'adresse ne change jamais : la pile d'écrans vit dans `zustand`, avec `history.pushState` pour le geste retour. En changer peut couper l'accès à la caméra.

|Écran|De haut en bas|Étape|
|---|---|---|
|Accueil|Bandeau de jours ; anneau et grand chiffre ; addition « 1 961 − 633 » ; trois macros ; journal ; bouton +|1|
|Ajouter|Champ, clavier ouvert ; « Copier d'hier » ; « Déjà utilisés » ; résultats ; « Créer » ; en bas, « 3 aliments · 396 kcal » et « Terminé » ; boutons Code-barres (3), Photo, Photothèque et Étiquette (4), Sport et Eau (8)|1|
|Entrée|Nom ; jour, heure, repas ; calories et macros ; portions ; lignes ; « Ajouter un aliment » ; « Noter à nouveau », « Supprimer »|1|
|Aliment|Nom ; base ; quatre valeurs ; mesure|1|
|Cibles|Calories, trois macros, ligne d'aide, « Enregistrer »|1|
|Réglages|Cibles ; export, import ; clé et modèles (4) ; report (8) ; sources ; version|2|
|Installer|Vu dans Safari seulement : « Partager », « Sur l'écran d'accueil », « Ajouter », avec un dessin par geste|2|
|Scanner|Caméra ; cadre ; « Prendre le code en photo » ; « Taper le code »|3|
|Setups|Recherche ; setups, l'actif en tête ; six objectifs|5|
|Estimation|Corps ; semaine type ; objectif ; « Voir le calcul » ; résultat fixe en bas avec « Utiliser », « Ajuster », « Fermer »|5|
|Recette|Nom ; lignes ; portions ; poids cuit ; valeurs par portion|6|
|Copier vers|Calendrier à choix multiple ; nombre d'entrées|6|
|Progrès|Poids ; moyennes ; mangé contre budget ; série ; IMC|8|
|Séance|Recherche ; activité ; durée ; allure ; « Noter »|8|

Gestes au plus, depuis l'accueil, frappe non comptée :

|Façon de noter|Gestes|Détail|Étape|
|---|---|---|---|
|Copier tout hier|1|Bouton du jour vide ; sinon 2, par +|1|
|Noter à nouveau|2|Appui long, « Noter à nouveau »|1|
|Un aliment|3|+, + de la ligne, « Terminé »|1|
|Trois aliments d'un repas|5|+, trois fois + de la ligne, « Terminé »|1|
|Code-barres|3|+, Code-barres, « Ajouter » ; un de plus au premier scan de chaque ouverture, P1|3|
|Photo|4|+, Photo, déclencher, « Utiliser la photo »|4|
|Phrase ou nom de recette|2|+, « Détailler avec l'IA »|4|
|Étiquette|5|+, Étiquette, déclencher, « Utiliser la photo », confirmer|4|
|Recette|3|Comme un aliment|6|
|Séance|4|+, Sport, activité, « Noter »|8|
|Eau|2|+, 25 cl|8|

États vides, avertissements et erreurs :

|Écran|Situation|Texte|Actions|Étape|
|---|---|---|---|---|
|Accueil|Jour vide|« Rien noté. »|« Copier d'hier », si hier a une entrée|1|
|Accueil|Sans cible|« 633 kcal mangées »|« Choisir mes cibles »|1|
|Accueil|Budget dépassé|« 120 de trop »|—|1|
|Accueil|Valeur inconnue|« au plus 1 895 »|Ouvrir la ligne « ? »|1|
|Ajouter|Rien trouvé|« Rien pour “quinoua”. »|« Créer “quinoua” »|1|
|Cibles|P et L trop hauts|« 107 kcal de trop : retire 27 g de protéines ou 12 g de lipides. »|« Enregistrer » grisé|1|
|Réglages|Import refusé|« Ce fichier n'est pas une sauvegarde KCalculator. Rien n'a changé. »|« Choisir un autre fichier »|2|
|Réglages|Sauvegarde ancienne|« Dernière sauvegarde il y a 34 jours. »|« Exporter »|2|
|Partout|Nouvelle version|« Nouvelle version prête. »|« Recharger »|2|
|Partout|Deux fenêtres|« KCalculator est déjà ouverte ailleurs. »|« Réessayer »|2|
|Scanner|Caméra refusée|« Pas d'accès à la caméra. »|« Prendre le code en photo », « Taper le code »|3|
|Scanner|Produit inconnu|« Produit inconnu d'Open Food Facts. »|« Créer », « Choisir un aliment », « Plus tard »|3|
|Scanner|Sans réseau|« Pas de réseau. Produit noté, valeurs à venir. »|« Ajouter »|3|
|Accueil|Analyse en attente|« 1 repas en attente »|Ouvrir l'entrée|4|
|Entrée|Analyse ratée|Message de l'IA, sinon « L'analyse n'a pas abouti. »|« Reprendre », « Saisir à la main », « Supprimer »|4|
|Ajouter|Sans clé|« Ajoute ta clé pour analyser une photo ou une phrase. »|« Ouvrir Réglages »|4|
|Réglages|Clé refusée|« Clé refusée. »|« Modifier la clé »|4|
|Réglages|Plus de crédit|« Crédit épuisé ou plafond atteint. »|—|4|
|Estimation|Corps incomplet|« Il manque : taille, poids. »|« Utiliser » grisé|5|
|Estimation|Plus de 24 h|« Ta journée dépasse de 2 h. »|« Utiliser » grisé|5|
|Estimation|Sous le métabolisme de base|« 1 657 kcal, c'est moins que ce que ton corps dépense au repos : 1 718 kcal. »|« Utiliser 1 718 », « Garder 1 657 »|5|
|Progrès|Moins de deux pesées|« Encore une pesée pour tracer la courbe. »|« Peser »|8|
|Séance|Sport compris|« Déjà comptée dans ta cible. »|—|8|
|Accueil|Poids changé|« Ton poids a changé : recalculer ta cible ? »|« Voir », « Plus tard »|8|

## 7. Journal, entrées et copie

Une entrée est une somme de lignes ; tout le reste s'en déduit.

```
ligne      = quantité × mesure × valeur ÷ 100      mesure : grammes, ml ou pièces dans une unité (1 pour « g »)
                                                   valeur pour 1 pièce : pas de ÷ 100
entrée     = portions × somme des lignes
mangé      = somme des entrées du jour
reste      = budget − arrondi(mangé)               budget : partie 11
arrondi(x) = plus grand entier ≤ x + 0,5
```

### Étape 1

- **J1** Une entrée contient une ou plusieurs lignes et s'ouvre dans un seul écran, quelle que soit la façon de noter. Retirer la dernière ligne la supprime.
- **J2** Calcule sans arrondi intermédiaire. À l'écran : calories et grammes à l'unité, portions et mesures à deux décimales au plus.
- **J3** Les lignes portent les quantités d'une portion. Le compteur avance par 0,5 et accepte une saisie, de 0,05 à 50. Dès qu'il quitte 1, titre les lignes « Pour 1 portion ».
- **J4** Une entrée d'une seule ligne n'a pas de compteur : sa quantité absorbe les portions, qui reviennent à 1.
- **J5** L'entrée naît au premier aliment ajouté ; les suivants la rejoignent tant que la feuille d'ajout reste ouverte.
- **J6** Une entrée nouvelle prend le jour affiché et l'heure du moment. Le repas s'en déduit : petit-déjeuner avant 11 h, déjeuner avant 15 h, goûter avant 18 h, dîner ensuite.
- **J7** Jour, heure et repas se modifient. Changer l'heure redéduit le repas ; changer le repas laisse l'heure.
- **J8** Sans nom choisi, l'entrée porte ses trois premières lignes, coupées à leur première virgule : « Oeuf cru, riz blanc, tomate sans précision ».
- **J9** Le journal range les entrées par repas, puis par heure. Un repas noté a un intertitre, avec son total.
- **J10** Le bandeau montre sept jours et se balaie ; toucher le titre ouvre un calendrier, passé et futur sans limite.
- **J11** Toucher le grand chiffre bascule entre reste et mangé, macros comprises. Le choix est gardé.
- **J12** L'éditeur de quantité réunit un champ, les mesures de l'aliment et deux boutons. Pas de 10 en g et ml, de 0,5 sinon ; au plus 5 000 g ou ml, ou 100 mesures. Virgule ou point. Changer de mesure garde le poids.
- **J13** Changer l'aliment d'une ligne garde son poids. Si la nouvelle fiche compte à la pièce, la quantité devient 1.
- **J14** Chaque changement s'écrit aussitôt, sans bouton Enregistrer.
- **J15** Supprimer une entrée (appui long) ou une ligne (balayage) agit tout de suite ; « Annuler », 5 secondes, rétablit à l'identique.
- **J16** Une copie reprend nom, portions, lignes, quantités et marques, et relit les valeurs dans la fiche actuelle. Fiche disparue ou comptée autrement : elle garde celles de la ligne. Copie et original vivent ensuite séparément.
- **J17** « Copier d'hier » recopie les entrées de la veille du jour affiché, aux mêmes heures. Il ajoute sans rien remplacer et annonce « 3 entrées copiées », avec « Annuler ».
- **J18** « Noter à nouveau » copie une entrée à aujourd'hui, à l'heure du moment.
- **J19** Une valeur inconnue s'affiche « ? ». Un total qui en contient s'écrit « au moins », le reste « au plus ». Chaque nutriment compte ses propres inconnues.

### Étape 4

- **J20** Modifier les calories d'une entrée change ses portions : voulues ÷ somme des lignes. À une seule ligne, sa quantité change. Somme nulle ou inconnue : champ bloqué.
- **J21** Toucher une macro affiche la part de chaque ligne, en grammes.

### Étape 6

- **J22** « Copier vers… » part d'une entrée, d'un repas ou d'un jour et vise un ou plusieurs jours.

### Étape 8

- **J23** Fibres, sucres et sel s'ajoutent sous les macros, sur l'accueil et dans l'entrée ; le sel garde une décimale.
- **J24** Chaque jour du bandeau porte un point : pointillé, rien noté ; vert, de 90 à 110 % du budget ; orange, au-dessus ; gris, en dessous ou incomplet.

Exemples à tester :

|Règle|Départ|Résultat|
|---|---|---|
|J2|2 œufs, 150 g de riz cuit, 1 tomate|395,54, affiché 396 kcal ; P 18, G 54, L 11|
|J3|La même, 2 portions|791 kcal ; le riz reste à 150 g|
|J16|40 g d'une barre à 400 kcal, fiche corrigée à 450|Original 160, copie 180|
|J17|Hier 555,54 ; copie, riz passé à 200 g|Aujourd'hui 633, hier 556|
|J19|Budget 2 451 ; mangé 555,54 et une ligne « ? »|« au moins 556 », « au plus 1 895 »|
|J20|Entrée de 395,54, 600 voulues|Portions 1,5169, affichées 1,52|
|J20|100 g de riz cuit, 200 voulues|129 g|

## 8. Aliments et recherche

La table Ciqual donne les aliments courants, embarqués et cherchables sans réseau ; l'utilisateur crée le reste.

```
https://zenodo.org/records/17550133/files/<fichier>?download=1
alim_2025_11_03.xml      1,6 Mo   MD5 8e1171d63cee4b6010cfce25dd29243d   ALIM : alim_code, alim_nom_fr, alim_grp_code, alim_ssgrp_code
alim_grp_2025_11_03.xml  80 Ko    MD5 c31aeea90349c3aab86f98ef5f4f10da   ALIM_GRP : alim_ssgrp_code, alim_ssgrp_nom_fr
const_2025_11_03.xml     18 Ko    MD5 d8f2f25fdacb887bc993a6eeaf80f203   CONST : const_code, const_nom_fr
compo_2025_11_03.xml     69,2 Mo  MD5 2da725585946434df320d8041631998b   COMPO : alim_code, const_code, teneur
```

|Colonne de `food`|Code|Le libellé contient|
|---|---|---|
|`kcal`|328|« 1169/2011 », « kcal »|
|`protein`|25000|« Protéines », « Jones »|
|`carbs`|31000|« Glucides »|
|`fat`|40000|« Lipides »|
|`sugars`|32000|« Sucres »|
|`fiber`|34100|« Fibres »|
|`salt`|10004|« Sel »|

### Étape 1

- **A1** `scripts/import-ciqual.ts` télécharge les quatre fichiers, vérifie leur MD5 et écrit `public/ciqual.sqlite`. Il lit par blocs, comme `test_recherche.py` : « < » non échappés, encodage parfois `windows-1252`. Sans 3 484 aliments et 74 constituants, il s'arrête.
- **A2** Prends chaque valeur par son code, après contrôle des mots de son libellé. Un écart arrête l'import et montre le libellé lu.
- **A3** Lis les teneurs comme `lire_valeur` de `controles.py` : `-` donne NULL, « traces » et « < x » donnent 0, une forme imprévue arrête l'import.
- **A4** `food_group` est le code du groupe sur deux chiffres ; `food_subgroup` se déduit du nom du sous-groupe, comme dans `test_recherche.py`.
- **A5** Charge les mesures de `unites.csv`, dans l'ordre du fichier, sans le « 1 » du libellé. Pour celles sans code, choisis l'aliment Ciqual le plus proche et liste tes choix dans `PROGRESS.md`.
- **A6** L'import liste les valeurs absentes et les écarts d'énergie selon `controles.py`, sans corriger.
- **A7** À la première ouverture et à chaque nouvelle version, recopie `ciqual.sqlite` dans `food` et `food_unit`, en gardant identifiants, corrections, favoris et mesures de l'utilisateur.
- **A8** Une seule recherche d'aliments, pour la frappe et pour l'IA : `recherche.mjs` porté en TypeScript, ordre de tri inchangé, libellés découpés une fois au chargement.
- **A9** Elle part à deux lettres, à chaque frappe, sur Ciqual, les aliments personnels et les produits déjà utilisés. Vingt résultats au plus.
- **A10** « Déjà utilisés » passe avant : trois aliments au plus parmi les réponses, le plus récent d'abord. Champ vide : les vingt derniers.
- **A11** Un résultat montre nom, état (« CRU », « CUIT »), calories pour 100 g et quantité qu'ajoute son + : la dernière notée, sinon la première mesure, sinon 100 g, 100 ml ou 1 pièce. Toucher la ligne ajoute et ouvre l'entrée.
- **A12** « Créer » ferme toujours la liste. Seul le nom est obligatoire ; un champ vide est inconnu. Valeurs pour 100 g, 100 ml ou 1 pièce, mesure facultative. Bornes : 902 kcal et 100 g par macro pour 100 ; 5 000 kcal et 500 g à la pièce. L'aliment créé se modifie et se supprime.
- **A13** Une fiche pour 100 ml se compte en ml. Entre g et ml, 1 ml vaut 1 g, et l'éditeur l'écrit.

## 9. Produits et codes-barres

Open Food Facts donne les produits ; chaque produit lu reste sur l'iPhone et se rescanne sans réseau.

```
GET https://world.openfoodfacts.org/api/v3.6/product/{code}.json?cc=fr&lc=fr
    &fields=code,schema_version,product_name,product_name_fr,brands,quantity,product_quantity,
            product_quantity_unit,serving_size,serving_quantity,serving_quantity_unit,nutrition
    &app_name=KCalculator&app_version=1.0      un navigateur impose son User-Agent : l'appli se nomme ainsi
Trouvé : status « success », « success_with_warnings » ou « success_with_errors ». Inconnu : HTTP 404 ou « failure ».
Limite : 15 lectures par minute, délai 10 s.

GET https://search.openfoodfacts.org/search?q={texte}&langs=fr&page_size=20&fields=code,product_name,brands,quantity
Réponse : { hits: [...] }. Limite : 10 recherches par minute.
q suit la syntaxe Lucene : remplace : " ( ) [ ] { } * ? ~ ^ \ / + - ! & | par une espace, puis ajoute countries_tags:"en:france".

Export de l'étape 7 : https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz
0,9 Go compressé, colonnes séparées par des tabulations, un produit par ligne. Cellule vide : valeur inconnue.
Garde : countries_tags contient en:france ; nom, energy-kcal_100g, proteins_100g, carbohydrates_100g et fat_100g présents.
Trie par unique_scans_n décroissant.
```

|Besoin|Champ|Piège|
|---|---|---|
|Nom|`product_name_fr`, sinon `product_name`|Vide : « Produit » et le code|
|Base|`nutrition.aggregated_set.per` : `100g` ou `100ml`|Donne `basis`|
|État|`nutrition.aggregated_set.preparation`|`prepared` : prends dans `nutrition.input_sets` un jeu `as_sold`, hors `source: estimate`|
|Jeu par portion|`per: serving`, `per_quantity`|Valeur × 100 ÷ `per_quantity`, dès 5 g ; un jeu pour 100 passe avant|
|Énergie|`nutrients["energy-kcal"].value`|Aussi écrit `energy_kcal`. Absente : `energy-kj` ÷ 4,184|
|Macros|`proteins`, `carbohydrates`, `fat`|Glucides hors fibres|
|Autres|`fiber`, `sugars`, `salt`|`mg` : ÷ 1 000. Unité imprévue : NULL|
|Portion|`serving_quantity`, `serving_size`|Texte ou nombre|
|Contenu|`product_quantity`, `product_quantity_unit`|`g` ou `ml` seulement|
|Origine|`source` d'un nutriment|`estimate` : écris « valeur estimée » dans `quality_note`|

### Étape 3

- **P1** « Code-barres » ouvre la caméra arrière et lit EAN-13 et EAN-8 sans déclencher : `zxing-wasm`, une image toutes les 150 ms. iOS redemande l'accès à la caméra au premier scan de chaque ouverture. « Prendre le code en photo » et « Taper le code » s'en passent. Sur la fiche, « Ajouter » ferme ; « Et un autre » garde la caméra et la même entrée.
- **P2** Normalise le code : zéros de tête retirés, puis complété à 8 chiffres, ou à 13 s'il en reste plus de 8. Treize chiffres commençant par 2 : code propre au magasin, passe à P7.
- **P3** Cherche dans l'ordre : aliment personnel portant ce code, produit déjà dans `food`, Open Food Facts. Un produit lu reste dans `food`, sans expiration.
- **P4** La portion de l'emballage devient une mesure, « part (30 g) » ; le contenu entier, une autre, « paquet (500 g) ».
- **P5** Passe chaque fiche, personnelle comprise, à `controler` de `controles.py`. Une anomalie pose le badge « valeurs douteuses » et son motif, sans bloquer. Kilojoules pris pour des calories : propose la valeur ÷ 4,184.
- **P6** Corriger une fiche Ciqual ou produit écrit dans `food_correction`, s'annule et survit aux mises à jour. Depuis une entrée, la correction change cette ligne, pas les autres.
- **P7** Produit inconnu : propose de le créer d'après l'emballage, code gardé, de choisir un aliment proche ou de remettre à plus tard.
- **P8** Sans réseau, ou remis à plus tard, ajoute la ligne : code, 100 g par défaut, valeurs « ? ». Au lancement et au retour du réseau, cherche les codes en attente et remplis toutes les lignes vides du même code, copies comprises. Une ligne remplie ne bouge plus.
- **P9** « Produits en ligne », sous les résultats, cherche par nom et marque : un appel par appui, jamais à la frappe. Le produit choisi se lit ensuite par son code.

### Étape 7

- **P10** `scripts/build-pack.ts` lit l'export CSV en flux et écrit `public/produits_fr.sqlite`, 15 Mo au plus : 50 000 produits au plus, sans anomalie (P5).
- **P11** Le pack se télécharge en arrière-plan après la première ouverture, puis passe avant le réseau dans P3. Un produit utilisé se recopie dans `food` ; le pack reste un fichier à part.
- **P12** La recherche par nom interroge aussi le pack, sans réseau : présélection FTS5 sur les racines, puis tri A8.

## 10. Photo, texte et étiquette

L'IA dit ce qu'il y a et combien ; la base dit ce que ça vaut. Compte un quart à un tiers d'écart par repas : l'écran aide à corriger les poids.

```
POST https://api.anthropic.com/v1/messages      avec fetch, depuis la page
x-api-key: {clé}    anthropic-version: 2026-10-21    content-type: application/json
anthropic-dangerous-direct-browser-access: true      autorise l'appel direct depuis un navigateur
{
  "model": "claude-sonnet-5-6",
  "max_tokens": 4000,
  "system": {consignes},
  "output_config": { "effort": "low", "format": { "type": "json_schema", "schema": {schéma} } },
  "messages": [{ "role": "user", "content": [
    { "type": "image", "source": { "type": "base64", "media_type": "image/jpeg", "data": "…" } },
    { "type": "text", "text": "…" }
  ] }]
}
N'envoie pas temperature : elle est refusée. Sans texte, n'envoie pas de bloc text vide. Délai : 60 s.
Réponse : contrôle stop_reason, puis lis le dernier bloc text ; un bloc de raisonnement peut le précéder.
```

|Usage|Modèle|Consignes et schéma, dans `reference/ia/`|Coût estimé|
|---|---|---|---|
|Photo|`claude-sonnet-5-6`|`consignes-analyse.txt`, `schema-analyse.json`|0,02 $|
|Phrase, recette, correction|`claude-haiku-5-5`|Les mêmes|0,001 $|
|Choix dans la base|`claude-haiku-5-5`|`consignes-choix.txt`, `schema-choix.json`|0,0003 $|
|Étiquette|`claude-sonnet-5-6`|`consignes-etiquette.txt`, `schema-etiquette.json`|0,02 $|

### Étape 4

- **I1** La clé se tape dans Réglages, se vérifie par un appel court et reste dans le `localStorage` de l'appli installée, nulle part ailleurs : ni base, ni export, ni code, ni dépôt. L'écran conseille de fixer un plafond de dépense à cette clé.
- **I2** Tout appel passe par `src/ai/`, modèle réglable par usage. N'envoie que l'image et la note. Redessine l'image dans un canvas, grand côté de 1 344 pixels, JPEG à 0,8 : la position GPS disparaît.
- **I3** Envoie consignes et schémas tels quels. Contrôle la réponse avec `zod` et refuse toute clé absente du schéma, calories comprises.
- **I4** « Détailler avec l'IA », sous les résultats dès trois lettres, crée aussitôt une entrée à part, au nom du texte, en attente, puis la remplit.
- **I5** « Photo » ouvre l'appareil photo d'iOS (`<input type="file" accept="image/*" capture="environment">`) ; « Photothèque », le même champ sans `capture`. L'image choisie crée son entrée à l'heure du moment, portions à 1, et l'écran revient au journal. Un texte déjà tapé dans le champ de recherche part comme note.
- **I6** Rapproche chaque ligne de la base : choix mémorisé (I10), puis produit déjà utilisé si une marque est donnée, puis recherche A8 sur `nom`, `termes` et `alternatives`, huit candidats, même état d'abord. « frit » compte comme cuit ; « sec », « liquide » et « inconnu » n'excluent rien. Sans IA, retiens un candidat de même état dont la clé de tri vaut `palier` 0 et `couverture` 1.
- **I7** Les lignes restantes partent en un seul appel : nom, état, marque, candidats numérotés sans calories. Un numéro hors liste vaut 0. Appel échoué : prends le premier candidat.
- **I8** Une quantité donnée par l'utilisateur (`donnee`), dans une mesure connue de l'aliment, se convertit par la base. Sinon, garde l'unité et le poids de l'IA : `unit_amount` = grammes ÷ quantité. Hors de 1 à 2 000 g, fais confirmer.
- **I9** L'entrée compte tout de suite, marquée « ≈ » jusqu'à « C'est bon » ou la première modification. Mets en avant ses deux lignes les plus caloriques ; signale les lignes supposées.
- **I10** Quand l'utilisateur remplace l'aliment choisi par l'IA, propose d'abord les `alternatives` et mémorise son choix dans `food_match`.
- **I11** Une ligne sans aliment garde nom et poids, valeurs « ? », et propose chercher, scanner, créer.
- **I12** Une entrée sans ligne est en attente. L'analyse part au retour du réseau ou à l'ouverture, une à la fois, selon les états de `analysis` et le tableau d'erreurs. Une ligne saisie à la main annule l'attente.
- **I13** Garde la réponse brute, le modèle et la version du contrat. Une analyse réussie ne se relance jamais seule.
- **I14** « Corriger » envoie les lignes numérotées (nom, quantité, unité, grammes) et la phrase. Montre les différences avant d'appliquer : gardée, changée, ajoutée, retirée. Celles qui touchent une ligne d'origine `user` sont décochées.
- **I15** Le mode Étiquette lit le tableau nutritionnel, le contrôle (P5), l'affiche pour accord, puis crée ou corrige la fiche. Sans réseau, il ouvre la saisie à la main.
- **I16** Une entrée en attente ne se copie pas ; le message le dit : « 2 entrées copiées, 1 en attente laissée ».

|Erreur (I12)|Suite|
|---|---|
|Pas de réseau|Attente, sans compter d'essai|
|Appli fermée pendant l'envoi|Au lancement, `running` depuis plus de 2 min redevient `waiting`|
|Clé absente|Ouvre la clé dans Réglages, n'attend pas|
|401|« Clé refusée », pas de relance|
|402, ou 429 sans `retry-after`|« Crédit épuisé ou plafond atteint », pas de relance|
|429, 500, 529, délai dépassé|Deux relances selon `retry-after`, sinon à 5 puis 20 s ; ensuite, attente|
|`stop_reason` `max_tokens`|Une relance à 8 000|
|`stop_reason` `schema_enforcement_failed`|Une relance, puis échec|
|`stop_reason` `refusal`, 400, réponse refusée par I3|Échec, pas de relance|
|`statut` `aucun_aliment` ou `illisible`|Échec : la carte reste, avec le message de l'IA et ses trois actions|

Exemple : « 2 œufs » donne 100 g et 140 kcal par la base, même si l'IA annonce 110 g.

## 11. Cibles, setups et estimation

Une cible, c'est quatre nombres liés entre eux, saisis ou calculés, et chaque jour garde la sienne.

```
cible(j)    = dernière ligne de target_period avec from_day ≤ j ; avant la première, la première
sport(j)    = 0 si le sport est compris ; sinon arrondi((1 + écart) × somme des kcal nettes)      étape 8
report(j)   = 0 si éteint, ou si hier est vide, en attente ou incomplet ;                         étape 8
              sinon reste(hier), entre 0 et le plafond
budget(j)   = cible(j) + sport(j) + report(j)
glucides(j) = arrondi(max(0 ; budget(j) − 4 P − 9 L) ÷ 4)
```

### Étape 1

- **C1** 4 × protéines + 9 × lipides + 4 × glucides = calories, à 2 kcal près. Changer calories, protéines ou lipides recalcule les glucides ; changer les glucides recalcule les calories.
- **C2** Protéines et lipides au-dessus des calories : enregistrement bloqué, excès affiché en kcal et en grammes, arrondi au-dessus.
- **C3** Nombres entiers : 800 à 10 000 kcal, 0 à 1 000 g par macro.
- **C4** Enregistrer écrit le setup « Mes cibles » et la ligne d'aujourd'hui de `target_period`, jamais une ligne passée.
- **C5** Protéines et lipides du jour restent ceux de la cible ; les glucides prennent la différence.
- **C6** Une ligne d'aide explique pourquoi macros et calories peuvent différer : les calories mangées viennent de la base, fibres et alcool compris.

### Étape 5

- **C7** Les setups se cherchent sans accents ni casse, se créent, se dupliquent, se renomment et se suppriment, sauf l'actif. Nom unique.
- **C8** Activer un setup ou modifier l'actif vaut dès aujourd'hui. Aucun jour passé ne change, même si le setup est supprimé.
- **C9** « Estimer mes calories », sur Cibles, ouvre l'estimation, facultative et sans réseau. Choisir l'un des six objectifs de `golden.json`, sous la liste des setups, l'ouvre aussi, objectif réglé, et crée un setup à son nom.
- **C10** Un seul corps pour tous les setups : sexe, date de naissance, taille, masse grasse facultative, formule. Le poids saisi devient la pesée du jour. Bornes : 30 à 300 kg, 120 à 230 cm, 15 à 100 ans, 3 à 60 %. Katch-McArdle demande une masse grasse.
- **C11** Une seule semaine type, préremplie par `journeeParDefaut`, heures par quart. Les loisirs sont le reste jusqu'à 24 h, non modifiable. Les MET se modifient sous « Avancé ».
- **C12** Les sports se cherchent parmi les 61 activités : heures par semaine et, pour la course, allure de 2:30 à 15:00 par km. Garde identifiant, heures et allure, pas le MET.
- **C13** Porte `moteur-corrige.mjs` en TypeScript. Les dix cas de `golden.json` rendent `corrige` : entiers identiques, autres valeurs à 0,000001 près.
- **C14** Protéines de 1,4 à 3,2 g/kg, par 0,1 ; lipides de 0,8 à 1,8, par 0,05. L'objectif les règle ; une valeur réglée à la main reste, et « Valeurs conseillées » la remet.
- **C15** Le résultat suit chaque saisie : calories, macros, pourcentages à somme de 100, cible actuelle en regard.
- **C16** Une journée de plus de 24 h, ou le cas C2, bloque « Utiliser ».
- **C17** Cible sous le métabolisme de base : explique-le sans juger et propose ce métabolisme, arrondi au-dessus ; garder la valeur calculée reste possible. Une cible tapée à la main affiche la même phrase, sans bloquer.
- **C18** « Utiliser » copie les quatre nombres dans le setup, garde la trace du calcul (`estimate`) et l'active. « Ajuster » ouvre Cibles avec ces nombres. « Fermer » ne change rien et garde la saisie.
- **C19** « Voir le calcul » déroule chaque étape avec ses nombres, NAP à trois décimales, et la marge courante de 12 %.

### Étape 8

- **C20** « Ma cible contient déjà mon sport » se règle par setup. Oui, par défaut : une séance ne change rien. Non : l'estimation ignore les sports de la semaine type, et chaque séance s'ajoute au jour, selon l'écart de l'objectif (0 pour un setup fait à la main).
- **C21** Report : option de Réglages, éteinte par défaut, plafond de 200 kcal, réglable de 50 à 500.
- **C22** Si la dernière pesée déplace d'au moins 50 kcal la cible d'un setup estimé, l'accueil propose de la recalculer, sans rien changer seul.

```
bmr     = Mifflin-St Jeor : 10 × kg + 6,25 × cm − 5 × ans + (homme : 5 ; femme : −161)
          Katch-McArdle   : 370 + 21,6 × kg × (1 − masse grasse ÷ 100)
met     = table des activités ; course : max(3 ; 0,85 × 60 ÷ allure + 1,5), allure en minutes par km
loisirs = 24 − autres heures − heures de sport par semaine ÷ 7, à 1,4 MET
nap     = somme de (heures × met) sur 24 h ÷ 24
dej     = bmr × nap
cible   = arrondi(dej × (1 + écart))
P       = arrondi(kg × g/kg)     L = arrondi(kg × g/kg)     G = arrondi(max(0 ; cible − 4 P − 9 L) ÷ 4)
```

Exemples à tester, dont un profil fictif : homme, 80 kg, 180 cm, 30 ans, sans sport.

|Règle|Départ|Résultat|
|---|---|---|
|C1|P 150, L 70 ; de 2 000 à 1 800 kcal|Glucides de 193 à 143 g|
|C2|1 663 kcal, P 240, L 90|107 kcal de trop : 27 g de protéines ou 12 g de lipides|
|C6|300 g de lentilles cuites|375 kcal, contre 331 par les macros|
|C19|Profil fictif, objectif Sèche|1 780 × 1,377 = 2 451 ; −20 % : 1 961 kcal ; P 192, G 136, L 72|
|C17|Cas 7 : 1 657 calculés|1 718 proposés : P 204, G 52, L 77|
|C20|Même profil, course de 1 h à 6:00 par km|638 kcal nettes, 510 ajoutées : 2 471 kcal, G 264|
|C21|Le lendemain, reste 371, plafond 200|1 961 + 200 = 2 161 kcal, G 186|

## 12. Recettes et favoris

Une recette est une entrée réutilisable, écrite pour tout le plat.

### Étape 6

- **R1** Une recette a un nom, des lignes pour tout le plat, un nombre de portions et, s'il est pesé, le poids du plat cuit. Un repas enregistré est une recette d'une portion.
- **R2** Noter à la portion : l'entrée prend les lignes divisées par les portions de la recette, valeurs relues dans les fiches, et les portions mangées.
- **R3** Noter au poids : portions = poids servi ÷ poids cuit × portions de la recette.
- **R4** Une recette se cherche et s'ajoute comme un aliment. Seule, elle nomme l'entrée ; dans une entrée en cours, elle verse ses lignes pour une portion.
- **R5** « Enregistrer comme recette » reprend les lignes d'une entrée. Modifier une recette ne change aucun repas noté.
- **R6** Une étoile met un aliment ou une recette en favori, en tête de « Déjà utilisés ».

Exemple : 2 400 kcal, 4 portions, 1 200 g cuits ; 250 g servis font 0,83 portion et 500 kcal.

## 13. Poids, sport et eau

Le suivi informe ; il ne change une cible que si l'utilisateur l'a demandé.

### Étape 8

- **S1** Une pesée par jour, au dixième ; une nouvelle remplace celle du jour.
- **S2** Progrès trace le poids dès deux pesées, avec le poids visé. L'IMC est un nombre, sans couleur ni commentaire.
- **S3** Les moyennes portent sur les 7, 30 ou 90 derniers jours finis, sans les jours vides ou incomplets, dont le nombre s'affiche.
- **S4** Un diagramme compare mangé et budget, jour par jour.
- **S5** La série compte les jours d'affilée avec une entrée ; affiche à côté le total des jours notés.
- **S6** Une séance : activité, durée (la dernière, sinon 60 min), allure pour la course. Calories nettes figées : métabolisme de base ÷ 24 × heures × (MET − 1,4). Sans corps renseigné, ou au choix, elles se tapent.
- **S7** L'accueil montre les séances du jour et, selon C20, « + 510 sport » dans l'addition ou « déjà comptée ». Séances, eau et pesées ne se copient pas.
- **S8** En dernier, adopte en une fois les MET 2024 du tableau. Les tests de C13 gardent les valeurs d'origine.
- **S9** Eau : 25, 33 et 50 cl d'un toucher, total du jour modifiable, en litres, sans objectif.

Exemple de S3 : 2 000, 2 200 et « au moins 900 » donnent 2 100 sur deux jours.

|Activité|Page V1|Compendium 2024|Code|
|---|---|---|---|
|`walk-slow`|3,3|3,8|17190|
|`walk-brisk`|4,3|4,8|17200|
|`walk-fast`|5,0|5,5|17220|
|`bike-leisure`|5,5|4,0|01010|
|`spinning`|8,5|9,0|01270|
|`rowing-moderate`|7,0|7,5|02072|
|`rowing-vigorous`|8,5|11,0|02073|
|`swim-moderate`|7,0|8,0|18290|
|`circuit`|8,0|7,5|02040|
|`tabata`|9,5|11,0|02214|
|`functional`|8,0|7,5|02020|
|`tennis`|7,3|6,8|15675|
|`squash`|12,0|7,3|15652|
|`basketball`|6,5|7,5|15055|
|`trail`|10,0|9,3|12140|
|`ski-alpine`|5,3|6,3|19160|
|`snowboard`|5,3|6,3|19160|
|`ski-nordic`|9,0|8,5|19090|
|`surfing`|5,0|3,0|18220|

## 14. Données et état

`reference/schema.sql` est la base entière : quinze tables, trois vues, chacune commentée avec sa première étape.

### Étape 1

- **D1** À la création, exécute `schema.sql` en entier ; ensuite, une migration numérotée par changement (`user_version`), dans une transaction. À chaque ouverture, `PRAGMA foreign_keys = ON` d'abord. `journal_mode = WAL` est sans effet dans le navigateur.
- **D2** Un écran écrit dans SQLite, puis relit, totaux compris, par les vues. `zustand` ne garde que l'état d'écran.
- **D3** À l'ajout, la ligne copie les valeurs de `food_current`, corrections comprises, et ne les relit plus.
- **D4** Une saisie interrompue se retrouve à la réouverture (`draft.*`) ; la validation l'efface.
- **D5** Le jour est la date locale. Au retour au premier plan, si elle a changé, l'accueil passe à aujourd'hui.

### Étape 2

- **D6** « Exporter » écrit la base dans `kcalculator-AAAA-MM-JJ.db`, sans clé ni photos, et ouvre la feuille de partage (`navigator.share`), sinon télécharge. Réglages montre la date du dernier export et en propose un autre passé 30 jours.
- **D7** « Importer » contrôle le fichier dans une base provisoire (intégrité, tables, `user_version`), annonce ses entrées et ses dates, demande confirmation, puis remplace tout. Au moindre échec, la base en place reste. Un fichier plus ancien passe par les migrations.
- **D8** « Sources » cite « Anses. 2025. Ciqual French food composition table 2025. doi:10.5281/zenodo.17550133 », licence CC BY 4.0, et Open Food Facts, licence ODbL. Mets les mêmes mentions dans `README.md`.
- **D9** Au premier lancement, demande le stockage durable (`navigator.storage.persist()`). Réglages dit s'il est accordé et prévient que supprimer l'icône efface les repas.
- **D10** Ouverte dans Safari sur iPhone, l'appli n'affiche que l'écran Installer : Safari et l'appli installée ne partagent pas leurs données.
- **D11** Une nouvelle version se charge en arrière-plan, puis un bandeau propose « Recharger ». Jamais de rechargement pendant une saisie.

### Étape 4

- **D12** Une photo réduite se range dans IndexedDB ; la base garde son nom. Au lancement, efface celles qu'aucune entrée ne cite. Une copie ne la reprend pas.

## 15. Technique et installation

Une page statique en React et TypeScript, hébergée gratuitement sur GitHub Pages ; la base SQLite vit dans l'iPhone.

```
src/core/     calcul pur : nutrition, recherche, mesures, budget, estimation. Aucun appel au navigateur
src/db/       schéma, migrations, requêtes, derrière une interface Db : worker SQLite dans l'appli, node:sqlite dans les tests
src/off/      Open Food Facts          src/scan/     caméra et codes-barres
src/ai/       appels à l'IA            src/ui/       écrans
scripts/      import-ciqual.ts (npm run ciqual), build-pack.ts (npm run pack)
public/       ciqual.sqlite, produits_fr.sqlite, icônes, manifeste
e2e/          essais Playwright
```

- **Base** : `@sqlite.org/sqlite-wasm` dans un worker, fichiers OPFS par `installOpfsSAHPoolVfs`, sans en-tête serveur à régler. Export par `exportFile`, import par `importDb`. Une seule fenêtre à la fois. Repli automatique si OPFS manque : base en mémoire, recopiée dans IndexedDB après chaque écriture, même interface `Db`.
- **Schéma** : un script recopie `reference/schema.sql` dans `src/db/schema.ts`, et un test les compare.
- **Hors ligne** : `vite-plugin-pwa` met en cache l'appli, les `.wasm` et `ciqual.sqlite` (`maximumFileSizeToCacheInBytes` : 20 Mo). Rien ne vient d'un CDN. `zxing-wasm` va chercher le sien par défaut : règle `locateFile` avec `prepareZXingModule`.
- **Mise en ligne** : GitHub Actions publie sur `https://<compte>.github.io/kcalculator/`. `base: '/kcalculator/'` vaut pour les scripts, le manifeste et le service worker. Le dépôt est public : ni clé, ni repas, ni nom.
- **Vérification** : `npm run verif` enchaîne `tsc --noEmit`, `node --test "src/**/*.test.ts"`, `vite build` et `playwright test`. Node lit le TypeScript sans dépendance si les imports de `src/core/` et `src/db/` portent leur extension (`./rounding.ts`, option `allowImportingTsExtensions`).

|Bibliothèque|Version|Usage|
|---|---|---|
|`react`, `vite`, `typescript`|19, 8, 7|Écrans, construction, types|
|`vite-plugin-pwa`|2|Hors ligne, manifeste, mises à jour|
|`@sqlite.org/sqlite-wasm`|3.55|Base et recherche FTS5|
|`zxing-wasm`|3|Codes-barres|
|`zustand`, `zod`|5, 4|État d'écran ; contrôle des réponses|
|`@playwright/test`|1.66|Essais dans le navigateur|

```
node --version                                   # 22.18 au moins
npm create vite@latest ../kcal-neuf -- --template react-ts    # puis déplace son contenu ici
npm install @sqlite.org/sqlite-wasm zxing-wasm zustand zod
npm install -D vite-plugin-pwa @playwright/test
npx playwright install chromium webkit
gh auth status                                   # sinon, l'utilisateur lance gh auth login
gh repo create kcalculator --public --source . --push
gh api -X POST "repos/{owner}/{repo}/pages" -f build_type=workflow
```

**Sur l'iPhone, une seule fois, par l'utilisateur :**

1. Ouvrir l'adresse dans Safari, avec du réseau.
2. Toucher Partager, puis « Sur l'écran d'accueil », puis « Ajouter ».
3. Lancer KCalculator depuis son icône.
4. Dans Réglages, coller la clé Claude.

Les mises à jour arrivent ensuite seules, à chaque publication.

## 16. Qualité, confidentialité et garde-fous

L'appli répond vite, ne juge pas et ne laisse sortir que le nécessaire.

- Une frappe dans la recherche s'affiche en moins de 100 ms ; l'accueil s'ouvre sans indicateur d'attente.
- Écris à la française : « 1 961 kcal », « 12,5 g », « mardi 22 décembre ». Tutoie, en phrases courtes.
- Ni félicitation, ni reproche, ni rouge. N'encourage jamais à descendre sous une cible, ni à sauter un repas.
- L'estimation porte la mention « Calcul à 12 % près. Il ne remplace pas un avis médical. »
- Boutons de 44 points au moins, taille de texte d'iOS suivie (`font: -apple-system-body`), texte VoiceOver partout : « Riz blanc, 150 grammes, 233 kilocalories ». Une couleur double toujours un mot ou une forme.
- Une erreur imprévue affiche un texte à copier (écran, code, message), sans clé ni photo.
- Aucune mesure d'audience. L'écran de la clé dit ce qui part chez Anthropic : photo ou phrase, gardée environ 30 jours, sans entraînement sauf accord.

## 17. Étapes et recette finale

Tu vérifies chaque étape ; l'utilisateur essaie seulement le résultat.

Essais communs, dans Playwright : écran de 390 × 844, réseau coupé par `setOffline`, API simulées. Chromium pour tout, WebKit pour l'affichage. Regarde une capture de chaque écran, en clair et en sombre.

### Étape 1 : une journée entière en français

**Contenu** : J1 à J19, A1 à A13, C1 à C6, D1 à D5.

**Ordre** : base, import, calculs, puis écrans. Si l'import résiste, avance avec les 46 aliments réels.

**Vérifie** : scénario, étapes 1 à 5, 8 (mise à jour de Ciqual) et 11 ; 35 cas de recherche ; 46 aliments réels identiques après l'import ; exemples J et C. Sur la table entière, note dans `PROGRESS.md` les trois premiers résultats des 12 requêtes `DOUZE` de `test_recherche.py`. Dans le navigateur, réseau coupé : chercher, ajouter, copier hier, recharger la page sans rien perdre.

### Étape 2 : installation, sauvegarde, mises à jour

**Contenu** : D6 à D11, mise en ligne de la partie 15.

**Vérifie** : scénario, étape 12 ; import d'un fichier sain, abîmé, étranger, trop récent ; appli en ligne rouverte réseau coupé ; nouvelle version proposée ; repli IndexedDB forcé.

### Étape 3 : codes-barres et produits

**Contenu** : P1 à P9.

**Vérifie** : scénario, étapes 6 et 8 ; codes à 8, 12 et 13 chiffres ; une réponse enregistrée par piège du tableau ; mêmes verdicts que `controles.py` ; un code lu dans une caméra simulée, un autre dans une photo ; cinq vrais produits français lus depuis la page.

### Étape 4 : photo, phrase, étiquette

**Contenu** : I1 à I16, J20, J21, D12.

**Ordre** : phrase, photo, file d'attente, étiquette, correction.

**Vérifie** : scénario, étape 7 ; réponses types acceptées, réponse avec calories refusée ; rapprochement, conversion, différences ; tableau d'erreurs ; photo en attente réseau coupé, remplie à son retour.

### Étape 5 : setups et estimation

**Contenu** : C7 à C19.

**Vérifie** : dix cas de `golden.json` ; exemples C ; « seche » trouve « Sèche » ; blocages et plancher ; la cible d'hier ne bouge pas ; l'estimation rouverte retrouve la saisie.

### Étape 6 : recettes, favoris, copies

**Contenu** : R1 à R6, J22.

**Vérifie** : scénario, étape 10 ; un déjeuner copié sur trois jours ; une recette modifiée, repas inchangés.

### Étape 7 : produits hors ligne

**Contenu** : P10 à P12.

**Vérifie** : filtre sur un extrait de l'export ; taille du fichier ; vingt codes et vingt noms retrouvés, réseau coupé.

### Étape 8 : poids, sport, eau, progrès

**Contenu** : S1 à S9, C20 à C22, J23, J24.

**Vérifie** : scénario, étape 9 ; `modesSport` de `golden.json` ; moyennes, série et points avec des jours vides et incomplets.

### Recette finale, par l'utilisateur sur son iPhone

Une seule fois, en vingt minutes environ. Note d'abord un repas à la date d'hier.

- [ ] L'icône ouvre l'appli en plein écran. En mode avion aussi.
- [ ] 2 œufs, 150 g de riz blanc cuit, 1 tomate : 396 kcal, 18 g de protéines, 54 g de glucides, 11 g de lipides.
- [ ] En mode avion : chercher, ajouter, changer une quantité. Appli fermée puis rouverte, tout est là.
- [ ] « Copier d'hier » donne le même total. Changer la copie ne change pas hier.
- [ ] Trois produits de tes placards sont reconnus, avec les valeurs de l'emballage ou un badge.
- [ ] En mode avion, un produit courant jamais scanné est reconnu.
- [ ] « blanquette de veau » donne une entrée à plusieurs lignes, en grammes, marquée « ≈ ».
- [ ] Une assiette photographiée aussi. Changer un poids refait le total aussitôt.
- [ ] « C'était de la semoule, pas du riz » ne change que cette ligne, après accord.
- [ ] Une photo prise en mode avion attend, puis se remplit au retour du réseau.
- [ ] Une étiquette s'affiche pour accord avant d'être gardée.
- [ ] Estimation, homme, 80 kg, 180 cm, 30 ans, sans sport, Sèche : 1 961 kcal, 192 g de protéines, 136 g de glucides, 72 g de lipides. « Utiliser » change la cible d'aujourd'hui, pas celle d'hier.
- [ ] Une recette de 1 200 g une fois cuite, notée à 250 g, compte 250/1 200 de son total.
- [ ] Une course ne change rien quand le sport est compris dans la cible ; sinon, elle augmente le reste du nombre annoncé.
- [ ] Exporter, supprimer une entrée, importer : elle revient.

## 18. À lever, hors périmètre, décisions à confirmer

Ce qui n'est pas vérifié est ici, avec le test qui tranche et le repli à coder sans demander.

|Étape|À lever|Réussi si|Sinon|
|---|---|---|---|
|1|Codes et libellés Ciqual, sel surtout|A2 passe|Corrige le tableau d'après le libellé lu ; sel douteux : NULL|
|1|Classement sur la table entière|Le premier résultat des 12 requêtes est l'aliment courant|Ajuste les listes de mots, pas l'ordre de tri|
|1|Vitesse de recherche|Moins de 100 ms par frappe, processeur ralenti quatre fois|Attends 150 ms sans frappe avant de chercher|
|1|Poids des mesures de ménage|Valeurs plausibles|L'utilisateur les corrige à l'usage|
|2|OPFS dans l'appli installée|La base survit à une fermeture|Repli IndexedDB, choisi seul au lancement|
|3|Lecture v3.6 depuis une page web|Un code connu rend `nutrition.aggregated_set`|API v2 : `nutriments`, où `<nutriment>_modifier` à `-` veut dire absent|
|3|Recherche par nom depuis une page web|Elle rend des codes de produits vendus en France|Cherche par nom dans le pack seulement (P12)|
|3|Scan en direct sur l'iPhone|Un code lu en moins de 2 s|« Prendre le code en photo » suffit : garde les deux boutons visibles|
|4|Appel direct à l'API|JSON valide, `stop_reason` `end_turn`|Revois clé et en-têtes|
|4|Coût réel|Champ `usage` sur 10 photos : 0,02 $ pièce|Réduis l'image ou change de modèle|
|4|Modèle pour la photo|Sonnet 5.6 et Haiku 5.5 se choisissent dans Réglages|Garde Sonnet|
|7|Colonnes de l'export CSV|Les noms attendus sont sur la première ligne|Export Parquet, `food.parquet`, partie 20|
|8|MET 2024|Chaque ligne relue dans le PDF du Compendium|Garde la valeur de la page V1|

**Hors périmètre** : Android, iPad, publication, autres langues, unités impériales, IA embarquée, Apple Santé, widget, rappels, montre, Nutri-Score, acides gras saturés, alcool, et tout ce que la partie 5 écarte.

|Décision à confirmer par l'utilisateur|Par défaut|Sinon|
|---|---|---|
|Clé API Claude : environ 2 $ par mois, achat minimum de 5 $. Les abonnements Max, Ultra et Team incluent des crédits|Oui, collée à la fin|Tout marche, sauf photo, phrase et étiquette|
|Dépôt GitHub public, sans donnée personnelle|Oui|Dépôt privé et Cloudflare Pages|
|Se passer de score santé, badges, photos de progression, rapport PDF et partage|Oui|Une étape de plus|
|Nom sous l'icône|KCalculator|Calculator|
|iPhone sous iOS 17 au moins|Oui|Mettre iOS à jour|

## 19. Prompt de lancement

À coller dans Claude Code, ouvert dans le répertoire qui contient `PRD.md`, `CLAUDE.md` et `reference/`.

```
Construis KCalculator en entier, d'une traite, selon PRD.md.

1. Lis CLAUDE.md, PRD.md en entier, puis reference/schema.sql, reference/scenario-schema.py,
   reference/base/recherche.mjs et reference/base/test_recherche.py.
2. Vérifie node, git et gh auth status. S'il manque un accès, dis-le maintenant, avec toutes
   tes questions bloquantes en une fois. Sinon, commence sans attendre.
3. Enchaîne les étapes 1 à 8 de la partie 17. Après chacune : npm run verif, captures regardées,
   commit, PROGRESS.md. N'attends pas mon accord entre deux étapes.
4. Un blocage : applique le repli de la partie 18, note-le, continue.
5. À la fin, mets en ligne et donne-moi l'adresse à ouvrir dans Safari, la recette finale
   de la partie 17 et la liste des écarts.

Ce qui demande un compte, un mot de passe, une clé ou un paiement, c'est moi qui le fais.
```

## 20. Sources

Pages lues le 24 décembre 2026.

- Cal AI, observé de l'extérieur : https://screensdesign.com/showcase/cal-ai-calorie-tracker, https://screensdesign.com/apps/cal-ai-calorie-tracker/, https://feastgood.com/cal-ai-review/, https://apps.apple.com/us/app/cal-ai-calorie-tracker/id6480417616, https://justuseapp.com/en/app/6480417616/cal-ai-calorie-tracking/reviews ; disposition d'un clone : https://www.vibecodeapp.com/templates/cal-ai
- Ciqual 2025, Anses : https://zenodo.org/records/17550133
- Open Food Facts : https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/ et types officiels, https://www.npmjs.com/package/@openfoodfacts/openfoodfacts-nodejs
- PWA sur iPhone, extraits lus : accès à la caméra redemandé à chaque lancement, https://bugs.webkit.org/show_bug.cgi?id=327237 ; stockage et installation, https://progressivewebapps.com/platforms/ios-safari/ et https://synthetixis.com/writing/pwa-ios-2026
- Exports d'Open Food Facts : https://world.openfoodfacts.org/data ; Parquet : https://huggingface.co/datasets/openfoodfacts/product-database
- Bibliothèques web : fiches npm de `@sqlite.org/sqlite-wasm`, `zxing-wasm` et `vite-plugin-pwa`
- Claude : https://platform.claude.com/docs/en/about-claude/pricing, https://platform.claude.com/docs/en/manage-claude/api-and-data-retention, https://github.com/anthropics/skills
- Précision des photos de repas : https://arxiv.org/pdf/2610.26538
- Activités : https://pacompendium.com/wp-content/uploads/2024/01/2024-adult-compendium_1_2024.pdf
- Page KCalculator V1 de l'utilisateur : `reference/kcalculator-v1.html`
