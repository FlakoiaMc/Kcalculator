# Avancement

Le plan : `doc/plans/plan.md`. Les choix étape par étape : `doc/plans/etapes.md`. La base d'aliments : `doc/ciqual.md`.

| Étape | État |
|---|---|
| 1a. Fondations : calculs, recherche, Ciqual, base, démarrage, composants d'écran | Finie le 24 décembre 2026 |
| 1b. Écrans du journal | À faire. Accueil, Ajouter, Entrée, Aliment et Cibles sont des ébauches |
| 2 à 8, puis recette finale | À faire |

## Étape 1a

L'appli construite s'ouvre sur la vraie base, réseau coupé compris. On y cherche les 3 484 aliments de Ciqual ; on n'y note encore rien.

### Vérifié

| Quoi | Comment |
|---|---|
| Scénario, étapes 1 à 5, 8 et 11 | `src/db/scenario.test.ts`, avec les fonctions de l'appli |
| 35 cas de recherche | `src/core/search.test.ts` ; sur la table entière, 12 recherches et 84 mots de tous les jours : `scripts/ciqual/ciqual.test.ts` |
| 46 aliments réels après l'import | `scripts/ciqual/ciqual.test.ts` : identiques, sauf quatre valeurs où la base suit l'Anses (écart 1) |
| Exemples J et C de l'étape 1 | `src/core/*.test.ts`, `src/db/*.test.ts` |
| Réseau coupé : ouvrir, chercher, recharger, rouvrir sans perdre la saisie | `e2e/socle.spec.ts`. Ajouter et copier hier : étape 1b |
| Appli tuée en pleine écriture | `e2e/plateforme.spec.ts` ; trois cassures volontaires du moteur, toutes vues |
| Contenu de la base dans le navigateur | Relue dans OPFS et dans IndexedDB : 3 484 aliments et 50 mesures, égaux à `public/ciqual.sqlite` |
| Écrans regardés | Accueil et recherche, clair et sombre, 390 px, puis 320 px à 200 % de texte, Chromium et WebKit |

`npm run verif` passe en 1 min 42 : 354 tests et 205 essais de navigateur, Chromium et WebKit. Dans WebKit, 17 essais sont sautés : celui
de Playwright n'a ni OPFS (16) ni molette (1). Les deux lignes « x » sont un essai dont l'échec est attendu.

### Mesuré

Appli construite, Chromium, processeur ralenti quatre fois, médiane et pire cas :

| | OPFS | IndexedDB |
|---|---|---|
| Première ouverture, accueil affiché | 0,41 s, 1,21 s | 0,34 s, 0,35 s |
| Ouvertures suivantes, sans réseau | 0,32 s, 0,33 s | 0,30 s, 0,32 s |
| Touche tapée, lettre affichée | 8 ms, 64 ms | 8 ms, 72 ms |
| Touche tapée, résultats affichés | 28 ms, 98 ms | 29 ms, 88 ms |

Le ralentissement ne touche pas le worker de SQLite. S'il était ralenti autant, l'accueil s'ouvrirait en 1,7 s au plus (calculé, pas mesuré).

### Écarts au PRD et choix

1. **A2** Quatre valeurs de `corpus_reel_2025.json` ne sont pas celles de l'Anses : le groupe des flocons d'avoine (07, et non 03), les
   protéines, lipides et fibres du cola (infimes, pas nulles). La base suit l'Anses.
2. **A8** L'ordre de tri est intact. Deux ajouts dépassent les listes de l'original : 48 mots tapés seuls mettent un aliment précis en
   tête (« farine », « lasagnes »), et un produit ou un aliment personnel répond aussi aux mots tels que tapés.
3. **A6** Ciqual compte les polyols dans les glucides. L'import les retire avant le contrôle, sinon il signalerait 11 aliments justes.
4. **A7** Un aliment disparu de Ciqual est supprimé, sauf s'il est favori, corrigé, doté d'une mesure, retenu par l'IA ou cité quelque part.
5. **J2** Un poids s'écrit à l'unité dès 100 g, avec une décimale en dessous et deux sous 10 g.
6. **J8** Une virgule suivie d'un chiffre ne coupe pas le nom (« Lait 1,5 % ») ; une parenthèse restée ouverte part.
7. **J12** Au moins 0,01, car la base refuse zéro. Une quantité qui dépasse le maximum après un changement de mesure est gardée : le poids prime.
8. **J13** De « 1 pièce » vers une fiche en grammes, il n'y a pas de poids à garder : la ligne prend ce qu'ajouterait le +.
9. **J4, I9** Changer les portions d'une entrée d'une seule ligne change sa quantité, donc lève le « ≈ ».
10. **C4** Une cible datée d'après aujourd'hui (horloge reculée) n'est pas touchée.
11. **C20, C21** Sport et report valent 0 jusqu'à l'étape 8.
12. **Partie 15** IndexedDB ne sert que pour une base neuve. Née dans OPFS, une base qui ne s'ouvre plus donne une erreur, pas une appli vide.
13. **Méthode** Une partie des composants d'écran a été écrite avant ses essais. Contrôlés ensuite par 46 cassures volontaires, 45 vues ; la
    dernière ne change rien à l'usage.

### Reste à vérifier sur l'iPhone

- Base en OPFS : première ouverture, réouverture juste après avoir balayé l'appli, retour après une longue pause.
- Vitesse réelle de l'ouverture et de la recherche.
- Clavier et bas de feuille, feuille tirée vers le bas, geste retour, appui long, taille de texte du système, VoiceOver.
- L'arc orange n'a qu'un contraste de 2,6 sur fond clair. La couleur est imposée et le grand chiffre dit la même chose.

### Idées, pas dans le code

- Donner la même mesure aux aliments voisins : le + de l'huile d'olive, du beurre ou du pain ajoute 100 g, car `unites.csv` met la
  cuillère sur l'huile de colza, la noisette sur le beurre à 80 % et la baguette sur le pain blanc.
- Skyr, ramen et mojito n'existent pas dans Ciqual : à créer à la main, en attendant les produits.

## Mesures sans code dans `unites.csv` (A5)

| Mesure | Poids | Aliment Ciqual choisi |
|---|---|---|
| tomate cerise | 15 g | 20172, Tomate cerise, crue |
| c. à soupe de crème | 15 g | 19402, Crème, sans précision sur la matière grasse (aliment moyen) |
| c. à soupe, c. à café, morceau de sucre | 13, 4, 6 g | 31016, Sucre blanc |
| gousse d'ail | 5 g | 11000, Ail, cru |
| courgette | 200 g | 20020, Courgette, chair et peau, crue |
| c. à soupe de confiture | 20 g | 31006, Confiture ou marmelade, tout type de fruits, non allégée (aliment moyen) |
| c. à soupe de farine | 8 g | 9436, Farine de blé T55 |
| clémentine | 70 g | 13024, Clémentine ou mandarine, crue |
| verre de vin, 12,5 cl | 124 g | 5210, Vin (aliment moyen) |
| abricot | 45 g | 13000, Abricot, dénoyauté, cru |
| tranche de pain de mie | 35 g | 7200, Pain de mie blanc, préemballé |
| biscotte | 10 g | 7300, Biscotte classique |
| croissant | 50 g | 7603, Croissant, sans précision (aliment moyen) |
| pain au chocolat | 70 g | 7730, Pain au chocolat, artisanal |
| tranche de jambon cuit | 40 g | 28900, Jambon cuit, supérieur |

## Les 12 recherches de `test_recherche.py`

Trois premiers résultats sur la table entière, calories pour 100 g. « ~ » : une partie des mots seulement.

| Recherche | 1 | 2 | 3 |
|---|---|---|---|
| tomate | Tomate sans précision, crue (aliment moyen) (19) | Tomate, chair et peau, cuite (aliment moyen) (20) | Tomate, chair et peau, rôtie/cuite au four (24) |
| riz | Riz blanc, cuit, sans sel ajouté (155) | Riz blanc, cru (350) | Riz blanc, précuit, cuit, sans sel ajouté (?) |
| poulet | Poulet, viande et peau rôties/cuites au four (204) | Poulet, viande crue (109) | Poulet, viande et peau crues (173) |
| œuf | Oeuf cru (140) | Oeuf, blanc (blanc d'oeuf), cru (48) | Oeuf, jaune (jaune d'oeuf), cru (307) |
| pâtes | Pâtes sèches, standard, cuites, sans sel ajouté (167) | Pâtes sèches, standard, crues (364) | Pâtes fraîches, aux oeufs, cuites, sans sel ajouté (168) |
| pain | Pain (aliment moyen) (276) | Pain blanc, sans sel ajouté (282) | Pain blanc (par ex. : baguette, boule…) (287) |
| lait | Lait demi-écrémé (aliment moyen) (48) | Lait, sans précision sur la teneur en matière grasse, UHT (aliment moyen) (48) | Lait écrémé, pasteurisé (33) |
| yaourt | Yaourt ou lait fermenté, nature (50) | Yaourt ou lait fermenté, aux fruits (aliment moyen) (91) | Yaourt ou lait fermenté, nature ou aux fruits (aliment moyen) (73) |
| comté | Comté (413) | Agneau, côte ou côtelette, cuite (aliment moyen) (157) | Agneau, côte ou côtelette, grillée/poêlée (aliment moyen) (157) |
| saumon | Saumon, cuit, sans précision (aliment moyen) (205) | Saumon, grillé/poêlé (223) | Saumon, cuit à la vapeur (199) |
| pomme | Pomme, chair et peau, crue (54) | Pomme, chair sans peau, crue (aliment moyen) (51) | Pomme, chair sans peau, rôtie/cuite au four (53) |
| blanquette de veau | Blanquette de veau, préemballée (113) | ~Veau, viande, cuite (aliment moyen) (164) | ~Veau, rôti cuit (143) |
