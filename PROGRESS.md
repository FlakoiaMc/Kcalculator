# Avancement

**Où on en est** : la V2 est construite et éprouvée sur PC, étapes 11 à 17 de `doc/specs/PRD v2.md`, le seul PRD à jour. Reste la recette finale de sa partie 17, sur un vrai
iPhone et avec une vraie clé Claude. Celle de la V1, en ligne, attend toujours : les deux n'en font qu'une.

Les maquettes de la V2 : `doc/specs/v2/maquettes/`. Le document d'origine, fondu dans le PRD : `doc/specs/v2/PRD v2 evolutions.md`.

Le plan : `doc/plans/plan.md`. Les choix étape par étape : `doc/plans/etapes.md`. La base d'aliments : `doc/ciqual.md`.

| Étape | État |
|---|---|
| 1a. Fondations : calculs, recherche, Ciqual, base, démarrage, composants d'écran | Finie le 24 décembre 2026 |
| 1b. Écrans du journal : accueil, ajout, aliment, entrée, cibles | Finie le 24 décembre 2026 |
| 2. Installation, sauvegarde, mises à jour | Finie le 24 décembre 2026. En ligne depuis le 25 |
| 3. Codes-barres et produits | Finie le 24 décembre 2026 |
| 4. Photo, phrase, étiquette | Finie le 24 décembre 2026. Jamais essayée avec une vraie clé |
| 5. Setups et estimation | Finie le 24 décembre 2026 |
| 6. Recettes, favoris, copies | Finie le 24 décembre 2026 |
| 7. Produits hors ligne | Finie le 24 décembre 2026 |
| 8. Poids et progrès | Finie le 24 décembre 2026 |
| 9. Au plus près de Cal AI : visuels et fonctions | Finie le 24 décembre 2026 |
| 10. Revue de l'utilisateur | Finie le 25 décembre 2026 |
| 11. V2 : l'habillage et la journée | Construite le 25 décembre 2026 |
| 12. Un plat, ses aliments | Construite le 25 décembre 2026 |
| 13. Les images | Construite le 25 décembre 2026 |
| 14 et 15. Bibliothèque, catégories, low FODMAP | Construites le 25 décembre 2026 |
| 16. Le frigo | Construite le 25 décembre 2026. Jamais essayée avec une vraie clé |
| 17. L'analyse | Construite le 25 décembre 2026 |
| Recette finale | Faite sur PC pour la V1, et par deux testeurs pour la V2 ; tous les défauts corrigés. À faire par l'utilisateur sur son iPhone |

## Mise en ligne

En ligne depuis le 25 décembre 2026 : `https://flakoiamc.github.io/Kcalculator/`, majuscule comprise. Le dépôt est public, à la demande de l'utilisateur, après une fouille de tout
l'historique par trois relecteurs neufs. Chaque envoi sur `main` met l'appli à jour : `publier.yml` contrôle (types, tests, construction, deux essais de bout en
bout), puis publie. La suite entière se joue avant l'envoi.
**Les photos de TheMealDB ne s'y publient pas** : `.gitignore` tient hors du dépôt celles des maquettes de la V2 et les captures qui les montrent (`doc/specs/v2/maquettes/LISEZMOI.md`, « Crédits »).

## Frictions

Ce qui a fait perdre du temps, et ce qu'on en a fait. La règle : `CLAUDE.md`, « Améliorer la boucle ».

|Friction|Réponse|
|---|---|
|Chaque agent relançait tout : une heure de relecture par étape|`npm run essai`, un port chacun ; la suite entière, une seule fois|
|La suite entière bloquait le projet dix minutes|`npm run verif` joue une copie|
|Un essai cassait deux fois sur quinze, « la machine est lente ». C'était un vrai défaut : un chiffre tapé aussitôt après le toucher s'effaçait|`npm run verif` rejoue au calme, se souvient, et bloque à la seconde fois|
|Deux autres essais cassaient sur une machine chargée : ils allaient plus vite que l'appli|Un essai attend ce qu'il doit voir, jamais une durée : il pousse l'horloge jusqu'à l'obtenir|
|Un essai vert ici, rouge chez GitHub : deux cœurs au lieu de douze|`playwright.config.ts` : là-bas, deux essais à la fois et trois fois plus de patience|
|Captures ouvertes une par une|`checkScreen`, `npm run planche`|
|Règles sans essai, ou essais d'une règle retirée|`npm run regles`, jouée par `verif`|
|Clés et traces personnelles cherchées à la main avant chaque envoi|`scripts/depot.test.ts`|
|Consignes des agents réécrites à chaque workflow, seize fois|`.claude/workflows/chantier.js` : fichiers disjoints, un port chacun, moins de dix agents|
|Un chantier attendait l'autre alors que leurs fichiers ne se croisaient pas|Un second dossier de travail (`git worktree`) ; `chantier.js` prend un premier port et un rythme|
|Des essais de vitesse cassaient dès que dix agents travaillaient|`scripts/cpu.ts` compte le temps du processeur, pas l'attente|
|`npm run essai -- pack` jouait aussi `recherche-pack`|Le motif part du début du nom de fichier|
|Un sélecteur CSS trouvait « visible » un bouton couvert par un autre écran : l'essai ne prouvait rien|Un essai vise par le rôle ; `plus(page)` pour le + flottant|
|Cinq agents se sont écrit un raccourci pour rejouer un essai sans tout reconstruire, ou dans le moteur d'iOS|`npm run essai -- … --rejouer`, `--webkit`, `-g J35`|
|Chaque auteur prouvait son écran, personne ce que montre le suivant : un message faux passait en un éclair entre deux lots|L'orchestrateur écrit l'essai du parcours entier avant de lancer les auteurs (`e2e/etape-12.spec.ts`)|
|Un texte coupé dans une liste de choix, ou à 320 px en texte normal, ne se voyait pas|`checkScreen` mesure les choix et photographie aussi 320 px à 100 %|
|L'onglet Analyse s'ouvre sur une autre vue : six fichiers d'essais à reprendre|Un geste commun, `openBody(page)`, dans `e2e/app.ts`|
|Les essais passaient, et pourtant, sur les 730 vraies recettes : la même piste chaque semaine, un rendang pour « Fruits », un frigo où « oignon jaune » ne comptait pour rien|L'orchestrateur passe les vraies données dans les vraies fonctions, dans Node, avant de regarder les écrans|
|Deux agents ne pouvaient pas comparer leurs écrans aux maquettes en même temps|`npm run maquettes -- <motif> <port>`, un fichier de scènes par lot, et les photos des maquettes servies à la place du réseau|
|À chaque assemblage, un agent cherchait à la main le code et les styles devenus inutiles|`scripts/inutiles.test.ts`, avec les tests Node : il a trouvé deux fonctions mortes dès le premier passage|
|Un lot renommait un bouton, une dizaine de fichiers d'essais cassaient chez les autres|`chantier.js` : il donne l'ancien nom et le nouveau|
|Arrêté au bout de quatre minutes, `npm run essai` ne disait pas ce qui avait cassé|Il nomme les essais déjà cassés|
|Les fichiers d'un autre, à moitié écrits, cassaient la construction de trois agents, qui se sont fait une copie à la main|`npm run essai -- 4210 entree --seul src/ui/entry` : mes seuls fichiers, sur le dernier enregistrement|
|Le WebKit de Playwright vide les caches quand on recharge : une image n'y revenait jamais|`reopen(page)`, dans `e2e/app.ts`|

## V2

Construite le 25 décembre 2026, d'après `doc/specs/PRD v2.md`. Cinq chantiers d'agents, dont deux en même temps dans deux dossiers.

**Ajouté pendant la construction** : le découpage en aliments vaut aussi pour « Décrire » et les listes, quand la composition est connue ; l'IMC se situe
face à son repère ; l'objectif peut être une masse grasse ; l'estimation compte l'allaitement (C25).

**Éprouvée** par deux testeurs neufs, partis de la spec : dix-sept défauts prouvés, dont huit importants, tous corrigés. Aucun repas perdu dans les parcours ordinaires, aucune
donnée sortie du téléphone. Leurs essais restent : `e2e/recette-v2-plats.spec.ts` et `e2e/recette-v2-suivi.spec.ts`.

**Vérifié** : `npm run verif` au vert, 1 762 essais de calcul et 1 174 essais de navigateur, Chromium et WebKit ; chaque règle des étapes 1 à 17 a son essai. Pas vérifié : un vrai
iPhone, VoiceOver à l'oreille, et une vraie clé Claude, donc la photo du frigo, le lien, la traduction, « Détailler » et leurs coûts.

**De la V1 à la V2, pour de vrai** : la version en ligne installée dans un navigateur, un repas noté, puis la V2 publiée à la même adresse. L'appli propose « Nouvelle version prête. »,
« Recharger » ouvre la V2, et le goûter de 16 h 36 est dans Midi avec le même total. Joué dans Chromium et dans WebKit.

**Face aux maquettes** (`npm run maquettes`) : la disposition est la bonne partout. Neuf écrans sont sous 5 % d'écart ; les autres :

|Écran|Écart|Ce qui diffère|
|---|---|---|
|LowFODMAP, Recherche, Recettes-envies, Recette, Recette-adaptee, Frigo-recettes, Recettes, Filtres|10 à 54 %|D'autres recettes que celles, inventées, des maquettes : photos, noms, nombres|
|Frigo, Frigo-contenu|37 et 16 %|Les étiquettes se placent seules, sans se chevaucher ; « Vu aujourd'hui » en plus|
|Analyse, Analyse-reperes|26 et 8 %|D'autres chiffres : ceux des maquettes étaient un exemple|
|Jauge-trop|23 %|La scène, plus étroite que l'accueil, coupe la légende en deux. Sur l'accueil, elle tient : 4,1 %|
|Ajouter-plat, Repas, Tel-quel, Ajouter|6 à 11 %|« Pour 100 g » au-dessus de la liste, pourcentages dans les tuiles, heure, « ⋯ » des aliments, d'autres repas récents|

### Étape 11, l'habillage et la journée

Jetons, Manrope, kit, accueil en trois sections, puis chaque écran de la V1. Une seule fonction s'était perdue en route, retrouvée par son essai : après un +, le clavier se
rangeait.

**Écarts et choix**

1. **E1** Le scanner reste sombre : on y regarde une image.
2. **E2** Hors du kit et de l'accueil, chaque taille de texte est celle d'un jeton ; un essai le contrôle.
3. **E4** Dans le diagramme des calories, ce qui dépasse le budget est hachuré, sans être attribué à une macro.

### Étapes 14 et 15, la bibliothèque

**Tables** : 946 ingrédients, tous reliés à Ciqual, et 730 recettes sur 790. Chaque lot a été relu par un second agent, puis tout a été contrôlé. Vingt plats connus tombent à
25 % près de Ciqual pour 100 g ; quatre à 40 %, dont l'essai dit la raison.

**Écarts et choix**

1. **R9** 60 recettes écartées, leur raison à la fin de `data/recettes.csv` : friture comptée entière, eau de cuisson jetée, riz déjà cuit compté cru, ingrédient principal absent,
   ail ou oignon demandé par les étapes et oublié de la liste.
2. **R16** Low FODMAP : 12 recettes telles quelles et 117 de plus en changeant une à trois choses, contre 15 et 240 estimées. Aucune ne contient ail, oignon, échalote ou poireau. Quatre
   aliments s'ajoutent à la liste, sources publiques à l'appui. La vanille n'y est pas nommée : elle reste écartée, et 62 recettes avec elle.
3. **R17** Une version adaptée garde les trois quarts du plat : une soupe à l'oignon n'en a pas.
4. **R10** « Beef » s'affiche « Bœuf » et compte comme du haché à 15 %, l'exemple du PRD : une trentaine de ragoûts sont un peu trop riches.
5. **R10** L'eau que boit le riz compte deux fois dans le poids d'une dizaine de plats, pas dans leurs calories.

### Étape 16, le frigo

**Écarts et choix**

1. **F3** La photo s'affiche entière, jamais recadrée : un cadre peut défiler avec elle. Il fait 44 px au moins, pour le doigt.
2. **F4** Deux variétés d'une même base, tomate et tomate cerise, font une ligne dans la liste ; chacune garde son cadre.
3. **F8** L'ancien contenu reste jusqu'à la première réponse du nouveau scan : une photo ratée ne vide pas le frigo.
4. **R7** La photo de la carte « Scanner mon frigo » vient d'Unsplash, citée dans `public/licences.txt`.

### Étape 17, l'analyse et le corps

**Écarts et choix**

1. **S23** L'orange remplace le kiwi dans les pistes : aucune recette n'emploie de kiwi. À qui ne mange ni viande ni poisson, le poisson ne se propose pas.
2. **S24, S25** Sans maquette : ces cartes suivent le langage de l'accueil.
3. **C22** Une masse grasse mesurée le jour même de l'estimation, mais après elle, ne propose pas de recalcul : il faut une mesure d'un autre jour.
4. **C25** L'Anses et l'Efsa donnent 500 kcal par jour pour l'allaitement, sans détail. L'appli suit le tableau mois par mois de la FAO et de l'OMS, dont c'est la moyenne. Avec
   du lait infantile, la moitié : aucune source ne le chiffre.

**Mesuré** : la bibliothèque entière se relit et se calcule sans figer l'écran, une pause de 108 ms au plus sur un processeur ralenti quatre fois, contre 590 au premier essai ;
90 jours d'analyse sur deux ans de journal, moins de 40 ms dans Node.

### Étape 12, un plat et ses aliments

Un plat cherché, choisi dans une liste, décrit ou scanné entre avec ses aliments, comme celui d'une photo. Le repas ouvert les montre un par un, dans ma part ou pour 100 g.

**Écarts et choix**

1. **P13** Trouvé dans le pack, un plat se dit « Tel quel pour l'instant. » même avec du réseau : sa liste se lit après « Ajouter », et ses aliments le remplacent aussitôt.
2. **P8** Un code noté sans réseau vaut 100 g par défaut ; si c'est un plat préparé, il se décompose à ce poids, pas à celui de sa part.
3. **A10** Une recette versée dans un repas commencé par des aliments laisse les siens un à un dans « Récents » : rien dans la base ne les distingue.
4. **J28, J36** Les pourcentages restent dans les tuiles, et « Pour 100 g » au-dessus de la liste, même là où la maquette ne les montre pas.
5. **A20** « Détailler avec Claude » n'a tourné qu'avec un Claude simulé.
6. **A18, R20** « Low FODMAP strict » allumé, la feuille d'ajout ne propose pas une recette de la bibliothèque à l'oignon. Pour en noter une déjà mangée : éteindre le filtre, ou
   « Détailler avec Claude ».
7. **J37** L'entrée retient ce que la cuisson a fait perdre, `loss_g`, et non un poids cuit : recalculé à chaque frappe, il s'oubliait. La migration 3 a changé avant sa mise en ligne.

**Vérifié** sur deux vraies réponses d'Open Food Facts, le 25 décembre 2026 : la moussaka de Fleury Michon se décompose en douze aliments, ses lasagnes non.

### Étape 13, les images

**Écarts et choix**

1. **A19** 40 % des aliments de Ciqual ont leur photo détourée. Kiwi, melon, raisin, chou-fleur, endive, camembert et clémentine gardent un dessin : TheMealDB ne les a pas.
2. **A19** Une cinquantaine d'aliments rares, manioc ou taro, ont leur photo dans la liste d'un repas et leur dessin dans sa vignette : elle ne lit pas la table des ingrédients.

## Étape 10

L'utilisateur a essayé l'appli et trié : `doc/plans/revue.md`. Ce qui ne lui sert pas est parti, avec son code ; Claude fait mieux, et se compte.

- **Retirés** : séances de sport, eau, série de jours, jalons, photos de progression. Leurs tables restent dans le schéma, vides : une vieille sauvegarde s'importe.
- **Photo** : Claude lit, l'appli rapproche de la base, Claude vérifie devant l'image, l'entrée se remplit sous le nom du plat (I18).
- **Décrire** : au clavier ou au micro, « Améliorer avec Claude » ou non. Sans lui, l'iPhone lit la phrase (A16).
- **Dépense** : chaque réponse de Claude comptée au tarif du jour, une barre par jour (I19).

**Vérifié** : 1251 tests Node et 876 essais de navigateur ; une recette par cinq testeurs neufs, puis deux autres sur la revue ; 150 phrases neuves lues sans Claude
par un troisième ; chaque écran regardé, plein et vide, en clair et en sombre.

**Écarts et choix**

1. **I18** Les consignes de la seconde lecture (`src/ai/check.ts`) n'ont jamais été essayées sur le vrai Claude : ni leur justesse, ni leur coût ne sont mesurés.
2. **I19** Un appel coupé avant sa réponse ne rend pas de jetons : il ne se compte pas. Haiku coûte cinq fois plus au-delà de 100 000 jetons par demande, que l'appli n'atteint pas.
3. **A16** Une phrase qui demande de comprendre (« la même chose qu'hier ») est pour Claude.
4. **Whoop et Apple Santé** : écartés. L'API de Whoop demande un secret gardé par un serveur ; une page web ne lit pas Santé.
5. **C20** L'appli n'a jamais été en ligne avec ce réglage : aucun jour passé n'en dépend.

## Étape 9

Demandée en cours de route : des écrans plus visuels et les fonctions qui manquaient. La comparaison avec Cal AI, faite sur sa fiche App Store et des
tests publiés, a donné la direction de `doc/plans/visuel.md`.

**Ajouté**

- **Accueil** : carte de calories et son anneau, un anneau à pictogramme par macro, deux pages à balayer (macros ; fibres, sucres, sel et score),
  anneau autour de chaque jour, cartes de repas avec leur photo ou leurs aliments en émojis.
- **Repas** : grande photo en tête, jour, heure et repas en pastilles, part de chaque macro. Même langage pour recettes, portions, produits scannés.
- **Progrès** : cartes poids et IMC, courbe sur 90 jours, 6 mois, 1 an ou tout, variations, barres empilées par macro face au budget ; un écran Pesées pour ajouter à une date passée, corriger, supprimer.
- **Ajouter** : cinq tuiles, « Décrire », listes Récents, Favoris, Recettes et Mes aliments sans rien taper. Scanner sur tout l'écran.
- **Premier lancement** : sept questions, qui se passent à tout moment, puis les cibles calculées par l'estimation de l'étape 5.
- **Score du jour** (0 à 100) : fonction pure, `src/core/score.ts` ; rien n'est stocké, l'IA n'y touche pas.

**Écarts et choix**

1. **Score** Fibres, sucres et sel manquent souvent dans Ciqual : une part inconnue sort du compte, le score se ramène à 100 et la carte le dit.
2. **Repères** Fibres 30 g et sucres 100 g au plus (Anses, 2016), sel 5 g au plus (OMS) : des repères d'adulte, pas des cibles.
3. **Variations** Sans pesée d'il y a 7, 30 ou 90 jours, à 3, 7 ou 15 jours près, « ? », plutôt qu'un écart d'une autre période.
4. **Premier lancement** « Combien de séances » compte une heure de musculation modérée chacune ; le sport se précise dans l'estimation.
5. **Couleurs** Le jaune et l'orange du PRD contrastent peu avec le blanc : un nombre écrit accompagne toujours l'anneau ou la barre.

**Défauts trouvés par la recette et corrigés** : un double toucher sur « Supprimer » d'une ligne effaçait le repas entier ; « Annuler » effaçait ce qui
avait été ajouté depuis ; une analyse rendue par « Annuler » ou par un import restait figée ; une base disparue rouvrait vide sans le dire ; passer dans une
autre appli perdait la photo d'une étiquette ; une ligne retirée revenait cochée dans une correction ; un repas supprimé restait lisible dans l'export ; et
une dizaine de textes ou de cas rares. Leurs essais : `e2e/recette-*.spec.ts`.

## Étape 8

Le poids et les statistiques ; ce qui reste d'hier peut se reporter. Les séances de sport, l'eau et la série, construites ici, ont été retirées à l'étape 10.

**Vérifié** : scénario, étape 9, et `modesSport` de `golden.json` (`src/db/progress.test.ts`, `src/core/budget.test.ts`) ; exemples C21
et S3 du PRD, par l'écran seul (`e2e/etape-8.spec.ts`) ; moyennes, série et points avec des jours vides, en attente et incomplets.

**Écarts et choix**

1. **C21** Le report s'arrête à un jour aux calories inconnues. Éteint puis rallumé, il repart de 200 kcal.
2. **C22** La proposition compare deux calculs du jour, avec l'ancien poids puis le nouveau : une semaine type qui change ne la déclenche pas.
3. **S3** Un jour dont une macro est inconnue est laissé de côté aussi : la moyenne baisserait à tort.
4. **S8** Les 19 MET du Compendium 2024 sont adoptés ; les dix cas de `golden.json` se rejouent avec les valeurs d'origine.

## Étape 7

Les 50 000 produits les plus scannés en France se cherchent et se scannent réseau coupé. Le fichier (7,4 Mo) arrive derrière, après Ciqual.

**Vérifié** : filtre sur un extrait de l'export, une ligne par piège (`scripts/pack/read.test.ts`) ; fichier livré, taille, nombre, aucune
anomalie (`scripts/pack/pack.test.ts`) ; vingt codes et vingt noms retrouvés réseau coupé, dès la première ouverture, avec les calories
relevées dans l'export sans passer par le pack (`e2e/etape-7.spec.ts`). Détails : `doc/produits.md`.

**Écarts et choix**

1. **P10** Un nom sur dix n'est pas en français : l'export nommé par le PRD préfère le nom anglais. Le même existe en français ; à
   l'utilisateur de dire s'il faut le télécharger (1,4 Go) et refaire le pack. 1 158 noms sans lettre latine sont écartés.
2. **P10** L'export ne dit pas si les valeurs valent pour 100 g ou 100 ml : l'unité du contenu, de la portion, puis la catégorie en décident.
3. **P11** Coupé ou abîmé, le fichier est jeté sans rien dire et repris au retour du réseau. Données réduites : il attend.
4. **P12** Une faute dans un mot tapé seul (« nutela ») ne trouve rien dans le pack ; avec un autre mot juste, si.
5. **A9** Vingt aliments, puis vingt produits au plus : un plafond commun ferait disparaître les produits.
6. **Règle 6** L'appli mise en cache prend la main dès la première ouverture (`clientsClaim`) : sans cela, le scanner échouait si le réseau
   tombait avant la première relance.

**Essais** : par défaut, ils n'installent plus le cache hors ligne et ne chargent plus le pack ; ceux qui en dépendent le demandent.

## Étape 6

Un repas devient une recette, se note à la portion ou au poids servi, et se copie vers plusieurs jours. Une étoile met un aliment ou une
recette en tête.

**Vérifié** : scénario, étape 10, et l'exemple du PRD, 250 g sur 1 200 font 500 kcal (`src/db/recipes.test.ts`) ; un déjeuner copié sur
trois jours, une recette modifiée sans toucher aux repas notés, une étoile, par l'écran seul (`e2e/etape-6.spec.ts`).

**Écarts et choix**

1. **R4** Une recette à 0,83 portion multiplierait l'aliment ajouté ensuite : ses lignes absorbent alors les portions, à total égal.
2. **R1** Une recette quittée sans ligne disparaît. Interrompue par une fermeture, elle se rouvre au lancement.
3. **R2, R3** « Ajouter » de la portion ramène d'où l'on vient, sans ouvrir l'entrée : trois gestes. De 0,05 à 50 portions, 5 000 g au plus.
4. **R6** Un favori jamais noté figure parmi les « Déjà utilisés ». L'étoile est au menu d'un résultat et sur la fiche.
5. **J22** L'annonce compte les entrées choisies : « 3 entrées copiées sur 2 jours ». On peut copier vers le jour même.
6. **A12** « Créer la recette » vient sous « Créer ».
7. **I11** Une ligne sans aliment, dans une recette, propose chercher ou créer, pas scanner.

## Étape 5

Une cible s'estime depuis le corps et la semaine type, ou se tape. Plusieurs setups se gardent ; un seul est actif.

**Vérifié** : les dix cas de `golden.json`, à l'identique (`src/core/estimate.test.ts`) ; exemples C de la partie 11 ; « seche » trouve
« Sèche » ; blocages et plancher ; la cible d'hier ne bouge pas ; l'estimation rouverte retrouve la saisie. Recette par l'écran seul, avec le
profil du PRD : 1 961 kcal, P 192, G 136, L 72 (`e2e/etape-5.spec.ts`).

**Écarts et choix**

1. **C10** Avec Katch-McArdle, seuls le poids et la masse grasse sont demandés : la formule ne lit rien d'autre.
2. **C7** La copie de « Sèche 2 » s'appelle « Sèche 3 ». L'actif dit en permanence pourquoi il ne se supprime pas.
3. **C18** « Fermer » garde la saisie dans `app_state`, clé `estimator` ; « Utiliser » et « Ajuster » l'effacent. « Utiliser » ramène à
   l'écran d'où l'on vient.
4. **C17** Sous le métabolisme de base, le bas affiche d'emblée les nombres remontés ; « Garder » reste à côté.
5. **C3** Une estimation hors des bornes de 800 à 10 000 kcal bloque « Utiliser », comme dans Cibles.

## Étape 4

Une phrase, une photo ou une étiquette devient un repas en grammes ; les calories viennent toujours de la base. Sans réseau, la demande
attend et se remplit seule. Une phrase corrige une entrée, après accord ligne par ligne.

**Vérifié, avec Claude simulé** : scénario, étape 7 (`src/db/analysis.test.ts`) ; une réponse avec des calories est refusée ; rapprochement,
conversion et différences (`src/core/match.test.ts`, `diff.test.ts`) ; chaque ligne du tableau d'erreurs (`src/ai/client.test.ts`) ; photo prise
réseau coupé, remplie à son retour ; clé absente de la base, de l'export et des erreurs (`e2e/cle.spec.ts`) ; recette de l'étape par
l'écran seul (`e2e/etape-4.spec.ts`).

**Écarts et choix**

1. **I6** « œuf » cuit retenait d'office « Oeuf, blanc, cuit ». Un aliment plus précis que le même dans un autre état passe maintenant par
   le choix de l'IA (I7).
2. **I7** Une correction ne fait pas d'appel de choix : choix mémorisé, candidat sûr, sinon premier candidat.
3. **I3** « ok » sans aucune ligne est refusé : l'entrée resterait en attente pour toujours.
4. **I8, I9** « supposé » et « poids à confirmer » disparaissent avec « C'est bon » ou la première modification de l'entrée.
5. **I5** Un texte déjà tapé part comme note : « Photo » et « Photothèque » restent alors sous « Détailler avec l'IA ».
6. **I12** Un repas en attente compte comme une valeur inconnue : le reste dit « au plus ». Rien de connu : « ? », jamais « au moins 0 ».
7. **I14** « Corriger » ne s'affiche que sur une entrée passée par l'IA. Boutons ajoutés : « Annuler la correction », « Ne rien changer ».
8. **I15** Depuis le scanner, « Lire l'étiquette » pour un produit inconnu, un code de magasin ou une fiche douteuse. La marque lue se
   joint au nom d'une fiche neuve.
9. **I1** Une clé se garde si elle est acceptée, ou si seul le crédit manque. Le plafond de dépense se fixe pour un espace de travail, pas
   par clé.
10. **I2** Deux réglages de modèle : « Photo et étiquette », « Texte ». Le choix dans la base suit « Texte ».

**Reste à vérifier avec ta clé, sur l'iPhone** : un vrai appel, son coût, l'appareil photo, une photo HEIC, l'appli passée derrière pendant
l'envoi.

## Étape 3

Un produit se scanne, se photographie ou se tape ; sa fiche vient d'Open Food Facts et reste sur l'iPhone. Une fiche se corrige.

**Vérifié** : scénario, étapes 6 et 8 (`src/db/products.test.ts`, `src/off/lookup.test.ts`) ; codes à 8, 12 et 13 chiffres ; un essai par piège
du tableau sur des réponses enregistrées (`src/off/product.test.ts`) ; un code lu dans une caméra simulée et un autre dans une photo
(`e2e/scanner-camera.spec.ts`, `e2e/scanner.spec.ts`) ; six vrais produits français lus depuis la page le 24 décembre 2026 : Nutella, Sésame
de Gerblé, Prince, Coca-Cola, Cristaline, Jockey 3 %.

**Écarts et choix**

1. **P9** Le filtre est `countries:"en:france"` : `countries_tags` rend HTTP 400.
2. **P3** Un produit trouvé sans calories ni macros compte comme inconnu : on propose de le créer. Seule la première marque est gardée.
3. **P5** Un produit garde le motif trouvé à sa lecture, qui tient compte de l'alcool et des kilojoules de l'emballage. Corrigé, il se juge
   sur ses nouvelles valeurs. Rien n'est réécrit dans `quality_note`.
4. **P6** Corriger ne va pas vers « ? » : un champ vidé reprend sa valeur d'origine. Seules les valeurs changées sont bornées.
5. **P6** Depuis une ligne, « Modifier la fiche » d'un aliment personnel fait aussi relire cette ligne, et elle seule.
6. **P8** La file laisse cinq lectures par minute à l'utilisateur. Une ligne remplie perd son code et ne bouge plus.
7. **A11** Le contenu entier d'un paquet se choisit mais ne se propose pas : le + du Nutella ajoute 100 g, pas 400.
8. **P1** Le code se lit dans toute l'image : le cadre sert à viser. « Créer » et « Choisir un aliment » reviennent à la feuille d'ajout.

**Reste à vérifier sur l'iPhone** : accès à la caméra, lecture de près, retour après l'appareil photo, photos HEIC. Fiche ouverte dans le
scanner, le geste retour quitte le scanner au lieu de rendre la caméra.

## Étape 2

Réglages s'ouvre : cibles, sauvegarde, stockage, sources, version. L'appli s'installe, se met à jour quand on le veut, et se restaure d'un fichier.

**Vérifié** : scénario, étape 12, dans Node ; export puis import complets sur OPFS et sur IndexedDB ; fichier étranger, abîmé, coupé, trop
récent, plus ancien ou en mode WAL (`src/db/backup.test.ts`, `e2e/sauvegarde.spec.ts`) ; appli en ligne rouverte réseau coupé et nouvelle
version proposée, sur une publication simulée (`e2e/socle.spec.ts`, `e2e/mise-a-jour.spec.ts`) ; écran Installer (`e2e/installer.spec.ts`).

**Écarts et choix**

1. **D7** L'import ne passe pas par `importDb` : les lignes du fichier contrôlé remplacent celles de la base dans une seule transaction.
   C'est elle qui garantit « au moindre échec, la base en place reste », dans les deux stockages.
2. **D7** Le fichier est d'abord migré, puis son schéma doit être identique à celui de la base en place.
3. **D6** « Passé 30 jours » commence au 31e. Jamais exporté, on compte depuis le premier jour noté.
4. **D9** « Déjà demandé » se garde dans `localStorage`, pas dans la base : une sauvegarde importée n'a pas à l'emporter.
5. **Base abîmée** : supprimer l'icône, réinstaller, importer la dernière sauvegarde (`README.md`).

**Reste à vérifier sur l'iPhone** : feuille de partage et choix d'un fichier, réponse au stockage durable, libellés d'iOS dans l'écran
Installer, passage d'une version à l'autre.

**Avant la mise en ligne** : dans les réglages Pages du dépôt, la source doit être « GitHub Actions ». `publier.yml` n'a jamais tourné.

`npm audit` signale quatre alertes modérées, toutes dans des outils de construction de `vite-plugin-pwa` (`glob`, `minimatch`) : rien n'en
part dans l'appli. Le seul correctif proposé est de revenir à sa version 1, contre la partie 15.

## Étape 1b

Une journée se note en entier, réseau coupé : ajouter, créer un aliment, corriger, copier hier, fixer ses cibles.

**Vérifié** : les 43 règles de l'étape 1 ont chacune au moins un essai (`npm run regles -- 1`). `e2e/etape-1.spec.ts` rejoue la recette du
PRD par l'écran seul, réseau coupé, sur la vraie table : 2 œufs, un bol de riz, une tomate font 396 kcal, P 18, G 54, L 11.

**Corrigé dans les fondations** : appli tuée pendant la création de ses fichiers, au premier lancement ; Ciqual qui n'arrive pas alors que
le téléphone se croit en ligne ; stockage qui se tait au retour au premier plan ; écriture lancée en parallèle dans une transaction
annulée ; étiquette « CUIT » sur « non cuite » et « à cuire ».

**Écarts et choix**

1. **J19** « n lignes à compléter » compte les lignes sans calories. S'il ne manque qu'une macro, c'est elle qui dit « au plus ».
2. **J19** Un total dont rien n'est connu s'écrit « ? kcal », pas « au moins 0 kcal ». Une macro dépassée dit « 8 g de trop ».
3. **A12** Une valeur trop haute reste affichée et bloque « Enregistrer », au lieu d'être ramenée en silence à la borne.
4. **A12** Une mesure vaut au plus 5 000 g ou ml, ou 100 pièces, comme les maximums de J12. Fibres, sucres et sel ne se saisissent pas ici.
5. **C1** Sans cible, taper les trois macros sans les calories remplit les calories.
6. **C2** Si retirer des protéines ou des lipides seuls ne suffit pas, la phrase le dit sans grammes.
7. **J13** « Changer l'aliment » n'a pas de + : la ligne garde son poids, un toucher suffit.

## Étape 1a

L'appli construite s'ouvre sur la vraie base, réseau coupé compris.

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
