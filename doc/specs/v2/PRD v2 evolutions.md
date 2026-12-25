# KCalculator : évolutions de la V2

Brief d'exécution pour Claude Code. 25 décembre 2026. La V1 est terminée ; ce document ne décrit que ce qui s'y ajoute et ce qui y change. Il est fondu depuis dans [PRD v2.md](../PRD%20v2.md), qui fait foi : construites, quelques règles ont changé.

Maquettes : [images](maquettes/captures/), [pages cliquables](maquettes/ecrans/), [mode d'emploi](maquettes/LISEZMOI.md).

## 1. En bref

La V2 garde tout ce que fait l'appli et lui donne un nouvel habillage, une journée en trois sections, des plats décomposés en aliments, un onglet de recettes, un scan du frigo et une analyse de l'assiette. Elle reste une PWA sans serveur, pour un seul utilisateur.

|Étape|Ce qu'elle apporte|
|---|---|
|11|**L'habillage et la journée** : pastel, clair seulement ; jauge à vingt blocs où ce qui reste est vide ; Matin, Midi, Soir ; un bandeau réduit qui garde calories et macros sous les yeux|
|12|**Un plat, ses aliments** : recherché, décrit, photographié ou scanné, un plat devient ses aliments en grammes dès que c'est possible ; sinon il se note tel quel|
|13|**Les images** : photo de l'emballage, aliment détouré, sinon le dessin actuel|
|14|**La bibliothèque de recettes** : 790 recettes gratuites, en français, calculées avec Ciqual, plus celles d'un lien collé|
|15|**Catégories, saison, low FODMAP** : calculées depuis la recette ; zéro ail, zéro oignon|
|16|**Le frigo** : une photo, ce qu'il contient, ce qu'on peut cuisiner|
|17|**L'analyse** : le style de l'assiette, neuf repères, deux pistes|

```mermaid
flowchart LR
  A["Recherche"] --> P["Un plat"]
  B["Phrase, photo"] --> P
  C["Code-barres"] --> P
  R["Bibliothèque, mes recettes, lien"] --> P
  F["Photo du frigo + placards"] --> R
  P --> D{"Décomposable ?"}
  D -- oui --> L["Ses aliments, en grammes"]
  D -- non --> Q["Une ligne, au poids ou à la part"]
  L --> J["Une carte du journal, un total"]
  Q --> J
  J --> N["Analyse : style, repères, pistes"]
  N --> R
```

## 2. Ce qui fait foi

L'ordre : ce document ; puis `../PRD v1.md` pour tout ce qu'il ne change pas ; puis les maquettes, pour l'habillage seulement : couleurs, tailles, espacements, place des éléments.

- Une fonction vue dans une maquette et écrite dans aucun des deux PRD n'existe pas.
- Une fonction de la V1 absente des maquettes reste, à sa place, avec les codes de la partie 4.
- Une règle de la V1 réécrite ici garde son numéro : son nouveau texte remplace l'ancien, et ses essais suivent. Les règles nouvelles continuent la numérotation ; E (apparence) et F (frigo) sont de nouvelles lettres. Aucune règle n'est retirée.
- Première tâche du chantier : fusionner les deux textes dans `doc/specs/PRD v2.md` (`CLAUDE.md`, « Comprendre »). `npm run regles` lira alors les règles et les étapes de ce document, écrites au même format. Ce fichier reste comme trace.

Ce que les maquettes ne montrent pas, et qui reste :

|Où|Ce qui reste|
|---|---|
|Accueil|Calendrier au toucher du titre, semaine à balayer (J10), « ⋯ » du jour, addition qui ouvre Cibles, bascule reste ou mangé (J11), report (C21), lignes à compléter, repas en attente, recalcul proposé (C22)|
|Journal|Appui long, « Noter à nouveau », « Copier vers… », « ≈ », « au moins » et « au plus », « Annuler » (J15 à J19, J22)|
|Ajouter|« Décrire », « Lire la phrase », « Détailler avec Claude », produits en ligne, « Créer » (A12, A16, I4, I17, P9)|
|Repas ouvert|Fibres, sucres et sel (J23), part des calories (J28), changer les calories (J20), part de chaque ligne (J21), « Corriger », « C'est bon », « Vérifié par Claude » (I9, I14, I18)|
|Écrans entiers|Aliment, Cibles, Setups, Estimation, Scanner, Étiquette, édition d'une recette, Copier vers, Score du jour, Pesées, Installer, Premier lancement, Réglages|

Série de jours, sport, eau, jalons et photos de progression ont été retirés de la V1 : ils ne reviennent pas.

## 3. Ce qui change dans la V1

|Dans la V1|Dans la V2|
|---|---|
|Thème clair ou sombre, qui suit iOS|Clair seulement : E1|
|Langage visuel de la partie 6, police système|Partie 4, Manrope : E2 à E5|
|Trois onglets|Quatre : Accueil, Recettes, Analyse, Réglages : E6|
|Quatre repas : J6, J7, J9, J16, J22|Trois sections : les mêmes, réécrites, et J31, J34|
|Grand chiffre, deux pages, anneaux, cartes : J11, J24 à J27|Jauge, bandeau réduit, tuiles, images : réécrites, et J32, J33|
|Compteur de portions, éditeur de quantité : J3, J4, J12|« Ma part » en parts ou en grammes, − et + sur chaque aliment : réécrites, et J35 à J37|
|Récents, résultats et dessin d'un aliment : A10, A11, A15|Un plat y compte pour un ; une image devant, deux groupes ; le dessin devient le repli : A10 et A11 réécrites, A17 à A20|
|Produit et pack hors ligne : P3, P10|Ingrédients et photo lus, colonnes en plus : réécrites, et P13, P14|
|Recette cherchée comme un aliment : R4|La bibliothèque s'y ajoute : réécrite, et R7 à R23|
|Onglet Progrès|« Corps » et « Assiette », dans Analyse : S16 à S23. Le contenu de S1 à S4 et S13 à S15 ne change pas|
|Usages et modèles de Claude : I2|Trois usages de plus : réécrite, et I20 à I22|
|Base en version 2 ; sources et photos : D8, D12|Version 3 : D14 à D17 ; D8 et D12 réécrites|
|Partie 3, règle 9 : ce qui sort de l'iPhone|S'y ajoutent : une photo de frigo, l'adresse d'une recette, les étapes d'une recette à traduire. Charger une image dit à son site quel aliment s'affiche, rien d'autre|
|Partie 17 : captures en clair et en sombre|En clair|

Mots nouveaux, à gauche à l'écran, au milieu dans le code :

|À l'écran|Code|Sens|
|---|---|---|
|Section|`meal`|Matin, Midi ou Soir. Remplace « repas » au sens de la V1 ; « un repas » désigne une entrée|
|Ma part|`portions`|Ce que j'ai mangé d'une entrée, en parts ou en grammes|
|Tel quel|—|Un plat en une seule ligne, faute de décomposition|
|Bibliothèque|`library`|Les recettes de TheMealDB, gardées sur l'iPhone|
|Mes recettes|`recipe`|Les miennes, celles d'un lien ou d'un repas, celles de la bibliothèque que j'ai modifiées ; à l'écran, les étoilées aussi|
|Version low FODMAP|`swap`|Une recette dont quelques ingrédients sont retirés ou remplacés|
|Frigo, placards|`stock`|Ce qu'il y a à la maison ; les placards ne manquent jamais|
|Famille|`family`|Le groupe d'un aliment : légume, poisson, volaille…|
|Repère|`guide`, `marker`|Une valeur conseillée à un adulte : fibres, sucres, sel d'un jour ; neuf familles sur une semaine. Ni cible, ni budget|
|Piste|`hint`|Une idée pour la suite, avec sa recette|
|Jeton|`token`|Un code du design : une couleur, une taille, un rayon|

## 4. Design

Le design est validé. Il se reprend tel quel : les codes ci-dessous, les images des maquettes, et un contrôle qui compare les deux.

### Maquettes

Vingt-sept images de 780 × 1 688, soit deux fois un écran de 390 × 844, dans `maquettes/captures/`. La page du même nom, dans `maquettes/ecrans/`, s'ouvre dans un navigateur et donne chaque mesure.

|Écran|Image|Règles|
|---|---|---|
|Accueil|[Main](maquettes/captures/Main.webp)|J24, J26, J32|
|Accueil, seconde page|[Accueil-reperes](maquettes/captures/Accueil-reperes.webp)|J23, J25, S10|
|Accueil défilé|[Accueil-journal](maquettes/captures/Accueil-journal.webp), [Journal-soir](maquettes/captures/Journal-soir.webp)|J9, J27, J33, J34|
|Budget dépassé|[Accueil-depasse](maquettes/captures/Accueil-depasse.webp), [Journal-depasse](maquettes/captures/Journal-depasse.webp)|E4, J32, J33|
|Jauge, trois états|[Jauge-reste](maquettes/captures/Jauge-reste.webp), [Jauge-soir](maquettes/captures/Jauge-soir.webp), [Jauge-trop](maquettes/captures/Jauge-trop.webp)|J32|
|Ajouter|[Ajouter](maquettes/captures/Ajouter.webp), [Ajouter-plat](maquettes/captures/Ajouter-plat.webp)|J31, A10, A11, A18|
|Repas ouvert|[Repas](maquettes/captures/Repas.webp), [Repas-aliments](maquettes/captures/Repas-aliments.webp)|J3, J35, J36, A17|
|Plat noté tel quel|[Tel-quel](maquettes/captures/Tel-quel.webp)|J4, A20|
|Recettes|[Recettes](maquettes/captures/Recettes.webp), [Recettes-envies](maquettes/captures/Recettes-envies.webp)|R7, R18, R22|
|Filtres et résultats|[Filtres](maquettes/captures/Filtres.webp), [Recherche](maquettes/captures/Recherche.webp)|R19 à R21|
|Fiche recette|[Recette](maquettes/captures/Recette.webp), [Recette-adaptee](maquettes/captures/Recette-adaptee.webp)|R11, R17|
|Contrôle low FODMAP|[LowFODMAP](maquettes/captures/LowFODMAP.webp)|R16|
|Frigo|[Frigo](maquettes/captures/Frigo.webp), [Frigo-contenu](maquettes/captures/Frigo-contenu.webp), [Frigo-recettes](maquettes/captures/Frigo-recettes.webp)|F1 à F8|
|Analyse|[Analyse](maquettes/captures/Analyse.webp), [Analyse-reperes](maquettes/captures/Analyse-reperes.webp)|S16 à S23|
|Palette|[Palette](maquettes/captures/Palette.webp)|E2, E3|

![Le jour](maquettes/planche-1-jour.webp)
![Les recettes](maquettes/planche-2-recettes.webp)
![Le frigo et l'analyse](maquettes/planche-3-frigo-analyse.webp)
![La jauge et le dépassement](maquettes/planche-4-jauge-depassement.webp)

### Couleurs

Les jetons sont dans [jetons.css](maquettes/jetons.css), prêt à reprendre dans `src/ui/theme.css`, et dans [jetons.json](maquettes/jetons.json), que lisent les essais. Les tableaux ci-dessous disent à quoi chacun sert ; en cas d'écart, `jetons.json` fait foi.

|Rôle|Jeton|Code|
|---|---|---|
|Fond de l'écran|`--bg`|`#FAF7F2`|
|Carte, choix actif d'un segment|`--card`, `--raised`|`#FFFFFF`|
|Champ, piste, bouton secondaire|`--fill`|`#F3EADF`|
|Filet entre deux lignes|`--line`|`#EDE4D9`|
|Texte|`--text`|`#26222E`|
|Texte discret|`--text-2`|`#6B6271`|
|Action, et elle seule|`--accent`|`#F7A36C`|
|Texte sur l'action|`--on-accent`|`#26222E`|
|Ce qui reste : intérieur, contour de 1,7 px|`--empty`, `--empty-line`|`#FAF7F2`, `#DCD2C5`|
|Ce qui dépasse|`--over`|Hachures à 45° : encre `#26222E` sur 4 px, crème `#FAF7F2` sur 2 px|
|Lueur en haut des onglets|`--glow`|`radial-gradient(130% 400px at 50% -130px, rgba(244,168,114,.36), rgba(244,168,114,0))`|
|Voile derrière une feuille|`--veil`|`rgba(38,26,18,.42)`|

|Sens|Fond : `-tile`|Plein : jauge, anneau, filet|Texte sur le fond : `-text`|Pictogramme sur blanc : `-icon`|
|---|---|---|---|---|
|Matin, `--morning`|`#F4E1A8`|`#EFCB6B`|`#664B04`|—|
|Midi, `--noon`|`#C6DEE9`|`#94C3DB`|`#1D5069`|—|
|Soir, `--evening`|`#CFD0E8`|`#918FCD`|`#423F88`|`#6F6CB8`|
|Protéines, `--protein`|`#F2CDCE`|`#E28D94`|`#8A2F3E`|`#CC5D69`|
|Glucides, `--carbs`|`#D6DBB4`|`#9FAE5E`|`#47541A`|`#74853A`|
|Lipides, `--fat`|`#EAD8BF`|`#C0935C`|`#5B3F14`|`#A0743A`|
|Fibres, sucres, sel, score, `--guide`|`#F0E6DA`|`#6B6271`|`#55505C`|`#6B6271`|

|Pastel décoratif|Fond : `--pastel-…`|Texte : `--on-…`|Catégories de recettes|
|---|---|---|---|
|Pêche, `peach`|`#F5D7BE`|`#87420F`|De saison, 15 min au plus ; onglet actif|
|Rose, `rose`|`#F2CDCE`|`#8A2F3E`|Protéiné|
|Sauge, `sage`|`#D6DBB4`|`#47541A`|Low FODMAP|
|Lavande, `lavender`|`#CFD0E8`|`#423F88`|Végétarien, Riche en fibres|
|Beurre, `butter`|`#F4E1A8`|`#664B04`|Léger, Dessert|
|Ciel, `sky`|`#C6DEE9`|`#1D5069`|Méditerranéen, Poisson|
|Noisette, `hazelnut`|`#EAD8BF`|`#5B3F14`|—|

Contrastes mesurés : texte sur son pastel, de 5,4 à 7 pour 1 ; encre sur l'orange, 7,7 ; texte discret sur le fond, 5,4, sur un champ, 4,9.

### Textes, rayons, ombres, tailles

Manrope, chiffres de largeur fixe. Tailles en pixels au réglage normal d'iOS, à écrire en rem (17 px) : elles suivent la taille de texte de l'iPhone. Les maquettes s'en écartent d'un pixel au plus.

|Jeton|Taille|Graisse|Espacement|Emploi|
|---|---|---|---|---|
|`--t-giant`|68|800|−0,05 em|Le grand chiffre de la jauge|
|`--t-big`|48|800|−0,05 em|Les calories d'un repas ouvert|
|`--t-screen`|28|800|−0,03 em|Le titre d'un onglet|
|`--t-title`|25|800|−0,03 em|Le nom d'un plat, le titre d'une feuille|
|`--t-number`|21|800|−0,03 em|Le nombre d'une tuile, les calories du bandeau|
|`--t-section`|19|800|−0,01 em|Un titre de section|
|`--t-strong`|16|800|−0,01 em|Les calories d'une carte, un bouton|
|`--t-body`|15|700|−0,01 em|Le nom d'un aliment ou d'un repas|
|`--t-quiet`|13|600|−0,01 em|Heure, poids, minutes|
|`--t-small`|12|600|−0,01 em|L'état d'une macro, une légende|
|`--t-tab`|11|700|−0,01 em|Un onglet|

|Rayon|px|Ombre|Valeur|
|---|---|---|---|
|Haut d'une feuille ou d'une fiche|34|Carte|`0 1px 2px rgba(74,52,30,.05), 0 10px 26px rgba(74,52,30,.08)`|
|Section du journal|30|Barre d'onglets|`0 0 0 1px #EDE4D9, 0 8px 24px rgba(56,34,14,.12)`|
|Carte|26|Bouton +|`0 10px 22px rgba(214,122,62,.38)`|
|Tuile|24|Bandeau réduit|`0 8px 22px rgba(74,52,30,.10)`|
|Vignette|18|Feuille|`0 -14px 40px rgba(30,18,8,.22)`|
|Bloc de la jauge|5|Assiette de diamètre d|`0 .07d .14d -.04d rgba(56,34,14,.45)`|
|Bouton, pastille, champ|999|Aliment détouré|`drop-shadow(0 .06d .07d rgba(56,34,14,.24))`|

Marge d'écran 16 px, 10 px entre deux cartes, cibles de 44 px au moins, bouton principal de 54, + de 64, vignette de 84.

### Composants

|Composant|Construction|
|---|---|
|Jauge|326 × 194. Arc de 210°, de 195° à −15°, centre (163, 153), rayons 150 et 113 ; 20 blocs aux coins arrondis de 3,5 px, 2,6° entre deux. Au centre : grand chiffre, « kcal restantes », addition dans une pastille. Dessous, une légende : Matin, Midi, Soir, Reste ou Trop|
|Bandeau réduit|Sur le fond de l'écran, coins bas de 26 px. Une phrase et les calories ; les 20 blocs à plat, 13 px de haut, 3 px entre eux ; trois colonnes : nom, grammes, filet de 9 px|
|Section|Fond de sa couleur, marge intérieure de 6 px ; en-tête de 44 px : signe (soleil levant, soleil, lune), nom, total, « ⋯ », + blanc de 34 px ; cartes blanches à 5 px l'une de l'autre|
|Carte de repas|Vignette sur un pastel ; nom sur deux lignes au plus, heure à droite ; calories, puis trois macros avec leur pictogramme|
|Tuile de macro|Rond blanc de 52 px avec son anneau et son pictogramme ; nombre, nom, état|
|Fiche|Image sur un pastel plein écran, puis un panneau crème à partir de 306 px. Bas fixe : l'action principale|
|Assiette|Photo prise du dessus, coupée en rond, posée avec son ombre|
|Aliment détouré|Image à fond transparent, avec son ombre portée|
|Barre d'onglets|Flottante, 64 px, à 16 px des bords ; l'onglet actif sur pêche ; le + à côté|

### Contrôle d'image

La maquette est l'étalon. Trois contrôles, du plus sûr au plus fin :

1. **Mêmes codes** : un essai lit `jetons.json` et `src/ui/theme.css`, et refuse un jeton absent ou différent.
2. **Même journée** : [decor.json](maquettes/decor.json) remplit la base des essais avec les repas des maquettes. L'appli affiche alors les mêmes chiffres : 920 kcal restantes, 577 avec la moussaka, 120 de trop avec le burrito. Une marge haute de 54 px remplace l'encoche.
3. **Même écran** : `npm run maquettes -- <motif>`, à écrire à l'étape 11, photographie l'appli dans ce décor, chaque capture sous le nom de sa maquette, puis lance [comparer.mjs](maquettes/source/comparer.mjs), déjà écrit : maquette, appli et écart côte à côte, classés du plus différent au plus proche.

Un écran se regarde toujours. Au-delà de 5 % d'écart, il se corrige, ou la raison va dans `PROGRESS.md`. Dans Recettes, Frigo et Analyse, les chiffres des maquettes sont des exemples : on y compare la disposition et les couleurs.

Changer une maquette : modifier `maquettes/source/`, puis `node doc/specs/v2/maquettes/source/construire.mjs --captures`, qui refait pages, images, planches et jetons en dix secondes.

### Étape 11 : l'habillage

- **E1** L'appli est toujours claire. `color-scheme: light`, une seule `theme-color`, `#FAF7F2`, manifeste compris. Le bloc sombre de `theme.css`, ses essais et ses captures disparaissent.
- **E2** Couleurs, textes, rayons et ombres viennent des jetons, jamais d'une valeur écrite dans un composant. Un écran sans maquette garde sa disposition de la V1 et prend ces jetons.
- **E3** Une couleur, un sens : matin beurre, midi ciel, soir lavande ; protéines rose, glucides sauge, lipides noisette ; repères et score gris. L'orange est réservé aux actions : le +, le bouton principal, l'appareil photo du frigo. La sauge dit aussi « dans le budget » et « atteint ». Derrière une photo, un pastel ne veut rien dire.
- **E4** Ce qui reste est vide, cerné d'un trait, sans couleur. Ce qui dépasse est hachuré, et le mot « de trop » l'accompagne : blocs de la jauge et du bandeau, filet et anneau d'une macro, anneau d'un jour. Jamais de rouge.
- **E5** Manrope est embarquée : un fichier variable, graisses 500 à 800, 25 Ko, licence OFL. La taille suit le réglage d'iOS : `font: -apple-system-body`, puis `font-family`. Les écrans tiennent à 320 px et en texte à 200 %.
- **E6** La barre d'onglets porte Accueil, Recettes, Analyse, Réglages ; le + est à côté, sur chacun (J30). Ses noms gardent leur taille quand le texte grossit, comme dans une barre d'iOS.

## 5. La journée

Trois sections au lieu de quatre repas, et une jauge qui dit d'un coup d'œil ce qui est mangé, quand, et ce qui reste.

### Étape 11 : la journée

- **J6** Une entrée nouvelle prend le jour affiché et l'heure du moment. Sa section s'en déduit : Matin avant 11 h, Midi avant 17 h, Soir ensuite. Dans la base, Matin est `breakfast`, Midi `lunch`, Soir `dinner` ; un ancien goûter, `snack`, s'affiche dans Midi et n'est pas réécrit.
- **J7** Jour, heure et section se modifient. Changer l'heure redéduit la section ; changer la section laisse l'heure. Un double toucher sur un jour ou une date ouvre le calendrier, sans rien déplacer.
- **J9** Le journal a toujours trois sections, chacune avec sa couleur, son total, « ⋯ » pour copier (J22) et son +. Les entrées s'y rangent par heure. Une section vide se réduit à son en-tête, sauf celle du moment (J34).
- **J11** Toucher le grand chiffre bascule entre reste et mangé, macros et bandeau compris. Le choix est gardé. Les blocs, eux, ne changent pas.
- **J16** Une copie reprend nom, portions, lignes, quantités, marques, recette et emballages d'origine, et relit les valeurs dans la fiche actuelle. Fiche disparue ou comptée autrement : elle garde celles de la ligne. Copie et original vivent ensuite séparément.
- **J22** « Copier vers… » part d'une entrée, d'une section ou d'un jour et vise un ou plusieurs jours.
- **J24** Chaque jour du bandeau de la semaine est entouré d'un anneau : vide et cerné, rien noté ; sauge, de 90 à 110 % du budget ; gris, en dessous ou incomplet, rempli à la mesure du mangé ; hachuré, au-dessus. Un jour à venir n'en a pas.
- **J25** L'accueil a deux pages, à balayer ou par les points : la jauge et les trois macros ; le score du jour, dans la même jauge en gris, avec fibres, sucres et sel ; toucher le score ouvre son détail (S10). Elles ont la même hauteur : le journal ne bouge pas.
- **J26** Un nutriment est une tuile : son nombre, son nom, son état (« restantes », « mangées », « de trop »), son anneau. L'anneau se remplit à l'ouverture et suit chaque changement ; au-delà de la cible, la part en trop est hachurée.
- **J27** Une entrée est une seule carte, quel que soit le nombre de ses aliments : image, nom, heure, calories, trois macros. L'image est sa photo, sinon celle de sa recette, sinon celle de son emballage, sinon celles de ses deux aliments les plus caloriques (A19). La toucher ouvre le repas, sur la même image en grand.
- **J31** Le + d'une section ouvre l'ajout sur cette section ; celui de la barre d'onglets, sur la section du moment. Matin, Midi, Soir, en tête de la feuille, la changent sans perdre ce qui est déjà ajouté. L'heure est celle du moment si elle tombe dans la section, sinon 8 h, 12 h 30 ou 19 h 30. Cela vaut pour tout ce qui naît de la feuille : aliment, recette, code-barres, phrase et photo (I4, I5). J7 ne vaut que dans un repas ouvert.
- **J32** La jauge a vingt blocs. Un bloc vaut le vingtième du budget, ou du mangé s'il le dépasse. Matin, midi et soir se suivent, chacun de sa couleur, la limite entre deux arrondie au bloc le plus proche ; ce qui reste est vide. Une section notée a toujours un bloc ; tant qu'il reste une calorie, un bloc au moins est vide ; dès qu'il y en a une de trop, un bloc au moins est hachuré. Sans cible, tout est vide et le chiffre dit le mangé ; une valeur inconnue ne compte pas et le chiffre dit « au plus » (J19).
- **J33** Quand la jauge quitte l'écran par le haut, un bandeau s'y fixe : « Aujourd'hui, il te reste 920 kcal », les vingt blocs à plat, puis ce qui reste en protéines, glucides et lipides, en grammes, chacun avec son filet. Dépassé : « 120 kcal de trop », « + 75 g ». Un autre jour, son nom remplace « Aujourd'hui, il te reste ». Le toucher remonte en haut.
- **J34** Aujourd'hui, la section du moment, si elle est vide, dit « Rien noté » et propose « Ajouter » et « Recettes sous 920 kcal » (R22), au reste du jour ; sans cible ou sans reste, « Recettes ». Un jour entièrement vide propose aussi « Copier d'hier », au-dessus des sections, si la veille a une entrée.

|Règle|Départ|Résultat|
|---|---|---|
|J6|Une pomme notée à 16 h 10|Midi|
|J31|+ de Matin, à 14 h 32|Matin, 8 h|
|J32|Budget 1 961 ; 314 le matin, 727 à midi|3 blocs beurre, 8 ciel, 9 vides ; « 920 »|
|J32|Le même, et 343 le soir|3, 8, 3 lavande, 6 vides ; « 577 »|
|J32|Le même, et 1 040 le soir|3, 7, 9 et 1 hachuré ; « 120 kcal de trop »|
|J32|20 kcal le matin|1 bloc beurre, 19 vides|
|J33|211 g de glucides mangés sur 136|« + 75 g » ; filet sauge à 64 %, le reste hachuré|

## 6. Un plat, ses aliments

Ajouter un plat, c'est ajouter ses aliments : leur poids fait le total, et chacun se change. Quand ce n'est pas possible, le plat reste une ligne. Dans le journal, une seule carte dans les deux cas.

|Façon d'ajouter|Ses aliments viennent de|Sinon, tel quel|
|---|---|---|
|Recherche|Mes recettes, puis la bibliothèque (R8), puis « Détailler avec Claude » (I4)|La fiche Ciqual ou le produit|
|Phrase, photo|Claude (I4, I5), ou l'appli sans lui (A16)|Une ligne « ? » à compléter (I11)|
|Code-barres|La liste d'ingrédients d'Open Food Facts, calée sur l'étiquette (P13)|Le produit|

### Étape 12

- **J3** « Ma part » règle ce que j'ai mangé d'une entrée, en parts ou en grammes. En parts : pas de 0,5, saisie de 0,05 à 50. En grammes : le poids de la part, par pas de 10 ; le changer change les parts. Si une ligne se compte à la pièce, sans poids, seules les parts existent. L'écran montre ce qu'il y a dans ma part ; la base garde les lignes pour une portion. Toute quantité tapée, ajoutée ou corrigée par une phrase (I14) est donc celle de ma part, divisée par les portions avant d'être écrite.
- **J4** Une entrée d'une seule ligne n'a pas de portions : « Ma part » règle alors la quantité de la ligne, en parts si l'aliment a une mesure « part », « paquet » ou « pièce », sinon en grammes.
- **J12** L'éditeur de quantité réunit un champ, les mesures de l'aliment et deux boutons. Pas de 10 en g et ml, de 1 à 20 g et en dessous, de 0,5 sinon ; au plus 5 000 g ou ml, ou 100 mesures. Virgule ou point. Changer de mesure garde le poids.
- **J35** Dans un repas ouvert, chaque aliment a son image, ses calories, sa quantité et deux boutons, − et +, au pas de J12. − s'arrête au dernier pas : pour retirer, on balaie. Toucher la quantité ouvre l'éditeur. « Ajouter un aliment » est en tête de la liste : une ligne seule à laquelle on en ajoute une autre devient un groupe, avec son nom (J8) et son total.
- **J36** Un repas se lit « Dans ma part, 300 g » ou « Pour 100 g ». Dans ma part, changer un aliment change le poids de la part. Pour 100 g, la part ne bouge pas : l'aliment changé garde la valeur tapée, au plus 100 g, et les autres se partagent le reste dans leurs proportions. Un aliment sans poids masque « Pour 100 g ».
- **J37** L'entrée d'une recette pesée cuite (R3) garde le poids d'une portion, `part_g`, que « Ma part » et « Pour 100 g » prennent à la place de la somme des lignes. Une ligne ajoutée, retirée ou changée le décale d'autant.
- **A10** « Déjà utilisés » passe avant : trois au plus parmi les réponses, le plus récent d'abord. Champ vide : les vingt derniers, sous « Récents » (A14). Une entrée née d'une recette, d'un emballage décomposé ou de Claude y compte pour un seul plat, avec son image, ses calories et le nombre de ses aliments ; son + la note à nouveau, dans la section choisie. Ses aliments n'y entrent pas un à un et ne changent pas la dernière quantité d'A11.
- **A11** Un résultat montre son image (A19), son nom court, son état en étiquette (« cru », « cuit »), la suite du nom, puis les calories de ce qu'ajoute son + et cette quantité : la dernière notée, sinon la première mesure, sinon 100 g, 100 ml ou 1 pièce ; en dessous, les calories pour 100 g ou la marque. Le contenu entier d'un paquet se choisit, il ne se propose pas. « (aliment moyen) » et « sans précision » ne s'affichent pas ; VoiceOver dit le nom entier. Toucher la ligne ajoute et ouvre l'entrée.
- **A17** Un plat s'ajoute aliment par aliment dès que c'est possible. L'entrée porte son nom et sa photo ; ses aliments, en grammes servis, sont ses lignes, et leur somme fait son total (J1). Rien ne force ce total.
- **A18** Chercher un plat donne deux groupes. « Aliment par aliment » : mes recettes puis la bibliothèque, quatre au plus, avec les calories d'une part, son poids, quatre de ses aliments en petit et leur nombre ; puis « Détailler avec Claude ». « Aliments et produits » : comme en V1 ; un plat emballé choisi là se décompose comme s'il était scanné (P13). Le premier groupe passe devant quand le meilleur aliment trouvé est un plat composé (groupe Ciqual 01) ou qu'aucun ne répond ; derrière, sinon. Sans recette, il n'en reste que « Détailler avec Claude », à la place que dit I4.
- **A20** Un plat noté tel quel est une ligne : « Parts » ou « Grammes », et ce que vaut une part, « 1 part = 300 g, 133 kcal pour 100 g ». Il propose « Détailler avec Claude », qui le remplace par ses aliments après accord.
- **P3** Cherche dans l'ordre : aliment personnel portant ce code, produit déjà dans `food`, pack hors ligne (P11), Open Food Facts. La lecture en ligne demande en plus `ingredients`, `categories_tags`, `food_groups_tags` et `image_front_small_url`. Un produit lu reste dans `food`, sans expiration. Sans calories ni macros, il compte comme inconnu. Un produit gardé de la V1, dont `parts_at` est vide, se relit une fois pour ses ingrédients, sa photo et sa famille, dans le pack puis en ligne : ni ses valeurs ni un repas noté ne changent.
- **P13** Un emballage rangé dans `en:meals` (plats préparés) se décompose si `reference/decomposer.mjs` rend une liste : 90 % de son poids en aliments connus, et l'étiquette retrouvée à 10 % près pour les calories, à 2,5 g près pour chaque macro. Le résultat reste dans `food_part` : le même plat se rescanne sans réseau. Trouvé dans le pack ou sans réseau, il s'ajoute tel quel, et se décompose seul si sa liste arrive le jour même et que personne ne l'a touché ; ensuite, par « Décomposer ».
- **P14** Une ligne née d'un emballage le retient (`from_food_id`). Le repas montre alors l'étiquette sous ses calories : « Étiquette : 384 kcal pour 300 g ». « Revenir à l'étiquette », dans « ⋯ », remplace ces lignes, et elles seules, par le produit en une ligne, au poids qu'elles font ; « Décomposer » fait l'inverse. La part est la portion de l'emballage, sinon son contenu entier jusqu'à 500 g, sinon 300 g.

P13, mesuré le 25 décembre 2026 sur les 150 plats préparés les plus scannés en France : 68 se décomposent, à 2 % près au milieu, en 5 ms chacun. Le reste se note tel quel, surtout faute d'ingrédients reconnus.

|Règle|Départ|Résultat|
|---|---|---|
|J3|2 œufs, 150 g de riz, 1 tomate ; 2 parts|791 kcal ; l'écran montre 4 œufs, 300 g de riz, 2 tomates|
|J36|Moussaka, 300 g ; dans ma part, bœuf de 72 à 102 g|Part de 330 g, 415 kcal|
|J36|La même ; pour 100 g, bœuf de 24 à 34 g|Part de 300 g : bœuf 102 g, aubergine 63 g, 392 kcal|
|A18|« moussaka »|Les recettes d'abord : la meilleure fiche est un plat composé|
|A18|« riz »|Les aliments d'abord|
|P13|Moussaka Fleury Michon, 128 kcal pour 100 g|12 aliments : bœuf 21,3 %, aubergine 21,2 %, tomate 14,1 %…|
|P13|Lasagnes à la bolognaise Fleury Michon|Tel quel : 399 kcal pour 300 g|

## 7. Les images

Une photo donne envie et se reconnaît plus vite qu'un nom. Elle ne bloque jamais rien : sans elle, le dessin de la V1.

### Étape 12 : le pack

- **P10** `scripts/build-pack.ts` lit l'export CSV en flux et écrit `public/produits_fr.sqlite`, 15 Mo au plus : 50 000 produits au plus, sans anomalie (P5). Trois colonnes de plus : `image`, la fin de `image_small_url`, ce qui dit la langue et la version de la photo ; `dish`, 1 si `categories_tags` contient `en:meals` ; `family` (S17). L'export international préfère le nom anglais, un produit sur dix ; l'export `fr.openfoodfacts.org.products.csv.gz` garde les noms français.

### Étape 13

- **A19** L'image d'un aliment, dans l'ordre : la photo de son emballage ; la photo détourée du même ingrédient chez TheMealDB, par une table de mots comme celle des dessins (A15) ; le dessin, sur un pastel. Elle se charge à l'affichage, prend sa place sans décaler l'écran, et reste sur l'iPhone (D15). Absente, abîmée ou sans réseau : le dessin, sans message.
- **D15** Les images vues se gardent dans IndexedDB, 50 Mo au plus, les plus anciennes effacées d'abord. Elles ne vont ni dans la base ni dans l'export, et se vident dans Réglages, « Stockage ».

```
Emballage   https://images.openfoodfacts.org/images/products/330/274/004/4786/front_fr.1123.200.jpg    11 Ko, CC BY-SA
            code sur 13 chiffres, coupé 3/3/3/4 ; la fin vient du pack ou de image_front_small_url
Aliment     https://www.themealdb.com/images/ingredients/Salmon-small.png    200 × 200, fond transparent, 27 Ko ; espace : « _ »
Plat        https://www.themealdb.com/images/media/meals/{…}.jpg/small, 10 Ko, dans une liste ; /medium, 38 Ko, sur sa fiche
Les trois répondent « Access-Control-Allow-Origin: * » : fetch, puis Blob dans IndexedDB.
```

Mesuré : 150 produits du pack tirés au hasard ont tous une photo de face. Une soixantaine d'aliments détourés couvre 38 % de Ciqual ; le dessin, 80 %.

## 8. Recettes

Les recettes viennent d'une API gratuite ; tout ce qu'on en dit, calories, catégories, saison, est calculé sur l'iPhone.

```
GET https://www.themealdb.com/api/json/v1/1/search.php?f=a      de a à z : 790 recettes, 1,9 Mo, depuis la page
Une recette : idMeal, strMeal, strCategory, strInstructions, strMealThumb, strSource, strIngredient1 à 20, strMeasure1 à 20. En anglais.
Ni portions, ni durée. Les adresses officielles se lisent librement ; rien n'autorise à republier ses textes ni ses photos :
aucun n'entre dans le dépôt, la construction ou l'export. Leur page demande un soutien pour une appli publiée sur un magasin.
```

### Étape 14 : la bibliothèque

- **R4** Une recette se cherche et s'ajoute comme un aliment : les miennes d'abord, puis la bibliothèque (A18). Seule, elle nomme l'entrée et lui donne sa photo ; dans une entrée en cours, elle verse ses lignes pour une part.
- **R7** L'onglet Recettes, de haut en bas : recherche et filtres ; « Scanner mon frigo » ; « De saison en décembre », ses fruits et légumes puis ses recettes ; « Selon ton envie », huit tuiles ; une rangée de recettes pour une envie. L'étoile, en haut, ouvre « Mes recettes » (R12) et « Ajouter une recette », à créer ou d'après un lien.
- **R8** La bibliothèque se télécharge en arrière-plan, une fois le pack arrivé (P11), ou tout de suite si l'onglet s'ouvre : 26 lectures, une à la fois. L'onglet dit alors « Les recettes arrivent : 12 lettres sur 26. » Coupée, elle reprend à la lettre manquante. Elle se relit une fois par mois au plus, et marche ensuite sans réseau.
- **R9** Deux tables du dépôt la rendent lisible : `data/ingredients.csv` et `data/recettes.csv`. Une recette absente de la seconde, ou dont un ingrédient ou une quantité ne se lit pas, ne s'affiche pas. `npm run recettes` télécharge la bibliothèque dans `.cache/`, joue sur elle les mêmes fonctions que l'appli, liste ce qui manque et refuse une part hors de 80 à 1 300 kcal ou de 0,3 à 6 kcal par gramme.
- **R23** Un aliment venu d'ailleurs, du frigo, d'un lien ou de mes recettes, prend la ligne d'`ingredients.csv` qui a son code Ciqual en `cru` ou en `servi`, sinon celle dont la `base` est son nom (I6). Sans ligne, il n'est ni de saison, ni low FODMAP, et il compte comme manquant.
- **R10** Chaque ingrédient devient un aliment Ciqual et un poids pour une part, servi : grammes crus ÷ portions × calories crues ÷ calories servies. Le total est ainsi celui des ingrédients crus, et le poids celui qu'on pèse dans l'assiette. Le poids d'une part est la somme de ses lignes.
- **R11** La fiche montre photo, nom, minutes, portions, source avec son lien, catégories, calories et macros d'une part, puis « Ingrédients » ou « Étapes ». « Pour 2 portions », en tête des ingrédients, règle combien on cuisine : les poids de la liste, crus, suivent ; les valeurs de la fiche restent celles d'une part. « Ajouter au soir » note une part, servie, dans la section du moment ou celle d'où l'on vient ; dessous, « Il te restera 297 kcal », ou « 120 de trop ».
- **R12** « Mes recettes » réunit les miennes, celles d'un lien, celles enregistrées d'un repas (R5), celles de la bibliothèque que j'ai modifiées, et les étoilées. Toutes sauf les étoilées sont dans la table `recipe` ; une recette modifiée remplace l'originale dans la recherche. Noter ou étoiler une recette ne la recopie pas : `recipe_star` garde son numéro. Une étoilée est aussi dans « Favoris » de la feuille d'ajout.
- **R13** « Coller un lien » lit une recette de n'importe quel site avec Claude (I22), l'affiche pour accord, portions et poids à corriger, la passe par R10 comme les autres, puis la range dans « Mes recettes ». Ses étapes ne se recopient pas : « Voir les étapes sur marmiton.org » ouvre la page. Sa photo est celle de l'utilisateur, sinon ses aliments.
- **R14** Les étapes sont en anglais à l'origine. Avec une clé et du réseau, ouvrir « Étapes » les traduit une fois (I21) et range la traduction à côté de la recette, dans le Cache (D16). Sinon elles s'affichent en anglais, et l'appli le dit.

```
ingredients.csv   cle;nom;base;cru;servi;ml;piece;mesures;placard;saison;fodmap          946 lignes, une par nom d'ingrédient
aubergine;Aubergine;aubergine;20053;20002;;300;;0;Aubergine;aubergine
beef;Bœuf haché, 15 %;bœuf;6254;6255;;;;0;;bœuf
garlic;Ail;ail;11000;11000;;5;bulb=50;1;;ail
tomato puree;Concentré de tomate;concentré de tomate;20068;20068;1.1;;tin=140;1;;concentré de tomate

recettes.csv      id;titre;portions;minutes;genre                                          790 lignes
53006;Moussaka;4;30;plat
```

|Colonne|Sens|
|---|---|
|`cle`|Le nom chez TheMealDB, en minuscules. Il donne aussi l'image de l'aliment|
|`base`|L'aliment pour le frigo : « chicken thighs » et « chicken breast » sont « poulet » (F6)|
|`cru`, `servi`|Codes Ciqual, avant et après cuisson ; les mêmes si rien ne cuit|
|`ml`, `piece`, `mesures`|Grammes d'un ml, pour les cuillères et les tasses ; d'une pièce ; d'une mesure nommée|
|`placard`|1 : proposé d'office dans les placards (F5)|
|`saison`, `fodmap`|Le nom dans `reference/saisons.json` et dans `reference/fodmap.csv` ; vide : ni saison, ni classement|
|`portions`, `minutes`|Lues dans les étapes quand elles y sont, sinon estimées ; vérifiées par R9|
|`genre`|plat, entrée, soupe, salade, accompagnement, petit-déjeuner, dessert, pain, sauce, boisson|

Mesures communes : cuillère à café 5 ml, à soupe 15 ml, tasse 240 ml, once 28 g, livre 454 g, pincée 0,5 g, « au goût » 1 g, fourchette « 2-3 » : le milieu. Sur les 8 152 quantités, 24 % sont en poids, 38 % en cuillères ou en tasses, 30 % en pièces, 7 % au goût. Cent poids de pièce couvrent 83 % des pièces, deux cents 92 %.

Exemple de R10, la moussaka 53006, quatre parts : bœuf 500 g, aubergine 300, yaourt 150, œuf 50, parmesan 15, tomate 400, concentré 66, pomme de terre 350. Une part : 429 g, 463 kcal, P 34, G 24, L 24 ; dont bœuf 112 g et aubergine 63 g.

### Étape 15 : catégories, saison, recherche

- **R15** Une catégorie se calcule depuis les lignes d'une part, jamais d'après le site. Une valeur inconnue empêche les catégories qui en dépendent.

|Catégorie|Règle, pour une part|
|---|---|
|Protéiné|20 % des calories viennent des protéines, et 20 g au moins|
|Riche en fibres|7,5 g au moins, le quart du repère du jour, et 1,5 g pour 100 kcal|
|Léger|1,25 kcal par gramme au plus, et 400 kcal au plus|
|Végétarien|Ni viande, ni charcuterie, ni poisson, ni bouillon de viande ou de poisson, ni gélatine|
|Poisson|50 g au moins de poisson ou de fruits de mer|
|Méditerranéen|75 g au moins de légumes, légumes secs ou fruits ; pas d'autre matière grasse ajoutée que l'huile d'olive ; ni viande rouge, ni charcuterie ; pas un dessert|
|Low FODMAP|R16|
|De saison|R18|
|15 min au plus|Ses minutes|
|Dessert|Son genre|

- **R18** Une recette est de saison quand elle a un fruit ou un légume frais du mois, et aucun hors saison, d'après `reference/saisons.json`. Un aliment de plus de neuf mois ne suffit pas à lui seul. Conserves, surgelés, secs, jus, herbes, ail, oignon et agrumes ne comptent pas.
- **R19** La recherche porte sur le titre, les ingrédients et les catégories, avec le moteur d'A8 : dès deux lettres, fautes tolérées, moins de 100 ms.
- **R20** Les filtres : « Low FODMAP strict », catégories, temps, « Tient dans ce qu'il me reste », « De saison », « Faisable avec mon frigo ». Le bouton compte en direct : « Voir 12 recettes ». À zéro, il est grisé et l'appli propose d'enlever le filtre qui bloque le plus : « Sans “15 min” : 8 recettes ». « Low FODMAP strict » se garde et vaut partout où l'appli propose une recette ; les autres s'oublient en quittant l'onglet.
- **R21** Partout où un plat se propose : photo, nom, calories d'une part, minutes, et deux catégories au plus, celle du filtre d'abord. Les résultats se trient par pertinence, calories, protéines ou temps.
- **R22** Les suggestions suivent le moment. « Recettes sous 920 kcal » ouvre les résultats filtrés sur le reste du jour et sur le genre : petit-déjeuner le matin ; plat, soupe, salade ou entrée ensuite. Les rangées changent d'ordre chaque jour, pas pendant la journée. Pains, sauces et boissons se cherchent, mais ne se proposent pas.

Mesuré, pour R18 : de 26 recettes en avril à 293 en septembre ; 87 en décembre.

## 9. Low FODMAP

Strict : zéro ail, zéro oignon, même en petite quantité, et rien qui ne soit pas connu comme pauvre.

### Étape 15 : low FODMAP

- **R16** Une recette est « Low FODMAP » si chacun de ses ingrédients est admis par `reference/fodmap.csv` : `oui` ; `plafond`, sans dépasser son poids pour une part ; `etiquette`, avec un rappel sur la fiche, « Vérifie : moutarde sans ail ni oignon ». Un `non`, un ingrédient absent de la liste, un libellé vague ou un poids inconnu suffit à la refuser. Toucher l'étiquette montre le contrôle : « 7 sur 7 », ingrédient par ingrédient, puis « Toujours écartés ». « Modifier » permet d'écarter ou de réadmettre un aliment. L'étiquette ne se met jamais sur un produit scanné.
- **R17** Une recette refusée a une « version low FODMAP » si `reference/echanges.csv` lève tous ses refus en trois changements au plus : retirer l'ail et l'oignon, prendre un lait sans lactose, des pâtes sans gluten… Avec le filtre, elle vient après celles qui passent telles quelles, sous « En changeant 1 à 3 choses », et sa carte dit quoi. Sa fiche s'ouvre alors sur cette version : ancien nom barré, calories et catégories refaites ; « Ajouter » la note ainsi. L'interrupteur revient à l'originale. Elle porte « Low FODMAP adaptée », jamais « Low FODMAP ».

|Estimé sur les 790 recettes, quatre parts chacune|Recettes|
|---|---|
|Telles quelles|15 environ|
|Avec un changement au plus|120 environ|
|Avec trois changements au plus|240 environ|

La fiche rappelle : « Cette liste est générale : ta tolérance se règle avec un médecin ou un diététicien. » Aucune mention « certifié », aucun logo : ces listes viennent de pages publiques, pas de l'appli de Monash University.

## 10. Frigo et placards

Une photo dit ce qu'il y a ; l'appli dit ce qu'on peut en faire. Elle ne dit pas combien il en reste.

### Étape 16

- **F1** « Scanner mon frigo » ouvre l'appareil photo d'iOS (I5). « + » ajoute une photo, quatre au plus : la porte, un bac, un placard ; elle seule part chez Claude, et la liste se complète. Pendant la lecture : « Claude regarde ton frigo… ».
- **F2** Claude nomme les aliments et dit où ils sont (I20), jamais leur poids ni leurs calories. L'appli rapproche chacun de la base (I6) et affiche ses calories pour 100 g ; sans fiche, « ? ».
- **F3** Sur la photo, un cadre arrondi entoure chaque aliment. Les quatre plus grands ont une étiquette pastel, avec image, nom et calories ; les autres, leur nom. Deux étiquettes ne se chevauchent pas : celle qui n'a pas de place n'est que dans la liste. Toucher un cadre ouvre l'aliment, à corriger ou à retirer.
- **F4** « Dans mon frigo » liste ce qui a été vu. × retire, avec « Annuler » ; « Ajouter un aliment » cherche (A8) ; corriger un nom s'en souvient (I10). La liste reste jusqu'au prochain scan, avec sa date ; après cinq jours : « Vu il y a 6 jours. Toujours bon ? ».
- **F5** « Toujours dans mes placards » part des ingrédients marqués `placard`, à retirer ou à compléter. Sel, poivre et eau y sont toujours. Un aliment des placards ne compte jamais comme manquant.
- **F6** Une recette est faisable selon ce qui manque : chacun de ses ingrédients dont la `base` n'est ni dans le frigo, ni dans les placards. « Tout est là », puis « Il manque 1 ou 2 choses », nommées. Au-delà de deux, elle ne s'affiche pas. À égalité, celle qui utilise le plus d'aliments du frigo passe devant.
- **F7** Les filtres et « Low FODMAP strict » valent aussi ici ; dans une version low FODMAP, c'est le remplaçant qui peut manquer.
- **F8** Le dernier scan, état et cadres, vit dans `app_state`, hors de la file des repas, jusqu'au suivant ; ses photos sont avec les autres (D12). Laissé en route, il reprend au retour du réseau. Sans clé ou sans réseau, la liste se compose à la main et les recettes faisables marchent.

Mesuré avec le frigo de la maquette et une quarantaine de produits de placard : 14 plats sans rien acheter, 56 avec une chose, 101 avec deux.

## 11. Analyse

L'analyse décrit, elle ne note pas. Elle part des familles d'aliments, donc des plats décomposés.

### Étape 12 : les familles

- **S17** Chaque aliment a une famille, par `reference/familles.mjs` : à l'import de Ciqual, dans le pack, à la lecture d'un produit. Un aliment créé à la main choisit la sienne, sans obligation. Une ligne sans famille, ou un plat pas détaillé (`dish`), ne compte dans aucun repère.

### Étape 17

- **S16** L'onglet Analyse remplace Progrès, en deux vues. « Assiette » : style, origine des protéines, trois curseurs, puis les calories par jour (S4, S15) et les macros en moyenne (S3). « Corps » : poids, IMC, courbe, variations et pesées (S1, S2, S13, S14). « Peser », en tête des deux vues, garde S1 à trois gestes : Analyse, « Peser », « Enregistrer ». En tête de l'Assiette, une seule période, écrite en dates : les 7, 30 ou 90 derniers jours finis.
- **S18** L'analyse porte sur les jours complets (S3) et demande 4 jours sur 7, 15 sur 30 ou 45 sur 90, et 60 % des calories dans une famille connue. Sinon elle dit ce qui manque. Les fois et les grammes par semaine se ramènent à sept jours ; l'écran dit combien de jours comptent.
- **S19** « D'où viennent tes protéines » partage les protéines de famille connue en six : végétal, poisson, volaille, laitages, œufs, viande rouge et charcuterie. Les parts font 100.
- **S20** Trois curseurs, chacun avec un point plein pour la période et un point creux pour celle d'avant. Poisson ou viande : fois où l'un ou l'autre dépasse 50 g dans une section. Végétal ou animal : part des protéines animales. Léger ou riche : calories par gramme, boissons exclues, de 0,8 à 2.
- **S21** Un titre dit le style, en deux parties au plus, d'après le tableau. Il décrit la période, sans adjectif de valeur.
- **S22** Neuf repères se comptent, d'après le tableau. Atteint : une coche. Sinon : un cercle pointillé, la valeur et le repère. « 7 repères sur 9 » ouvre leur liste.
- **S23** Deux pistes au plus : les repères manqués de plus loin, en part du repère. Chacune dit ce qui changerait, « Légumes secs : + 1 repas », et propose une recette de la bibliothèque : de saison d'abord, conforme à « Low FODMAP strict » s'il est allumé, d'un tiers du budget au plus. Pour un repère à ne pas dépasser, une recette de poisson, de volaille ou de légumes secs. Sans recette possible, un aliment. Rien à dire : pas de piste.

|S21, première partie|Quand|
|---|---|
|Méditerranéen|6 repères sur 9 au moins|
|Végétarien|Viande et poisson : 1 % des protéines au plus|
|Pescétarien|Viande : 1 % au plus ; poisson au-dessus|
|Flexitarien|Viande : 15 % au plus|
|Carné|Viande : 30 % au moins|
|Varié|Sinon|

Viande : rouge, volaille et charcuterie. La seconde partie est la première vraie : « végétarien » ou « pescétarien », après « Méditerranéen » ; « côté poisson », si le poisson apporte autant de protéines que la viande ; « léger », à 1,25 kcal par gramme au plus ; « riche », au-dessus de 1,45. Aucune : le titre n'a qu'une partie.

|S22, repère|Comment il se compte|Atteint|D'après|
|---|---|---|---|
|Légumes|Portions de 80 g|3 par jour|PNNS : 5 fruits et légumes, dont 3 légumes|
|Fruits|Portions de 80 g ; les jus, une par jour au plus|2 par jour|PNNS|
|Légumes secs|Sections avec 75 g cuits au moins|2 par semaine|PNNS|
|Céréales complètes|Portions de 120 kcal|1 par jour|PNNS|
|Fruits à coque|Poignées de 30 g|3 par semaine|MEDAS, critère 12|
|Poisson|Sections avec 50 g au moins|2 par semaine|PNNS|
|Huile d'olive|Part des lipides des matières grasses ajoutées|La moitié|MEDAS, critère 1|
|Viande rouge|Grammes, hors volaille|500 par semaine au plus|PNNS|
|Charcuterie|Grammes|150 par semaine au plus|PNNS|

|Règle|Départ|Résultat|
|---|---|---|
|S18|3 jours complets sur 7|« Encore 1 jour complet pour voir ton style. »|
|S20|Poisson 3 fois, viande 3 fois ; 1,3 kcal par gramme|Curseurs au milieu, et à 42 %|
|S21|7 repères ; poisson 26 % des protéines, viande 21 %|« Méditerranéen, côté poisson »|
|S21|3 repères ; viande 34 % ; 1,5 kcal par gramme|« Carné, riche »|
|S22|Légumes secs : 1 fois en 4 jours comptés|1,8 par semaine : pas atteint|
|S23|Fruits 1,6 sur 2 ; légumes secs 1 sur 2|Légumes secs d'abord, puis fruits|

## 12. Claude

Trois usages de plus, avec les mêmes règles : la clé reste sur l'iPhone, une réponse hors du schéma est refusée, Claude ne donne jamais de calories.

### Étapes 14 et 16

- **I2** Tout appel passe par `src/ai/`, deux modèles réglables, « Photo, frigo et étiquette » (Opus 5.6, Sonnet 5.6 ou Haiku 5.5) et « Texte, traduction et lien ». N'envoie que l'image et la note, ou le texte utile. Redessine l'image dans un canvas, grand côté de 1 344 pixels, JPEG à 0,8 : la position GPS disparaît.
- **I20** Frigo : les photos, numérotées, avec `consignes-frigo.txt` et `schema-frigo.json`. Les cadres sont en pixels de l'image envoyée : à cette taille, Claude ne la réduit pas. L'appli borne un cadre à l'image et ignore un cadre vide ou retourné ; l'aliment reste dans la liste.
- **I21** Traduction : les étapes d'une recette, avec `consignes-traduction.txt` et `schema-traduction.json`. Une réponse vide ou refusée laisse l'anglais.
- **I22** Lien : l'adresse, dans le message de l'utilisateur, avec `consignes-lien.txt`, `schema-lien.json` et l'outil `web_fetch_20250910`, `max_uses` à 1, `max_content_tokens` à 30 000. La réponse est le dernier bloc `text`. Une adresse de plus de 250 caractères perd ce qui suit « ? » ; une page que l'outil ne lit pas donne `pas_de_recette`.

|Usage|Modèle|`effort`, `max_tokens`|Coût estimé|
|---|---|---|---|
|Frigo|`claude-sonnet-5-6`|`medium`, 8 000|0,03 $ par photo|
|Traduction|`claude-haiku-5-5`|`low`, 4 000|0,0005 $|
|Lien|`claude-haiku-5-5`|`low`, 4 000|0,005 $|

Contrats dans [reference/ia/](reference/ia/), à recopier comme ceux de la V1 (`npm run schema`). L'enveloppe de l'appel, les erreurs et les relances sont celles de la partie 10 du PRD v1 ; « Dépense Claude » (I19) compte ces usages sous « Frigo », « Traduction » et « Lien ». L'écran de la clé dit ce qui part en plus : une photo du frigo, une adresse de recette.

|Erreur de `web_fetch` (I22)|Texte|
|---|---|
|`url_not_allowed`|« Ce site ne se laisse pas lire. »|
|`url_not_accessible`, `unavailable`|« La page ne répond pas. », et « Réessayer »|
|`statut` `pas_de_recette`|Le message de Claude, sinon « Pas de recette sur cette page. »|

## 13. Données et technique

La base passe en version 3 ; la bibliothèque et les images vivent à côté, et se retéléchargent.

### Étapes 11 à 17

- **D8** « Sources » cite l'Anses et Ciqual 2025 (CC BY 4.0), Open Food Facts (ODbL, photos CC BY-SA), TheMealDB pour les recettes et les photos d'aliments, l'Ademe pour les saisons, Manrope (OFL). Mets les mêmes mentions dans `README.md`.
- **D12** Une photo réduite se range dans IndexedDB ; la base garde son nom. Au lancement, efface celles que ni une entrée, ni une recette, ni le dernier scan du frigo (F8) ne cite. Une copie ne la reprend pas. Une image absente ou abîmée laisse place à celles des aliments (A19).
- **D14** `reference/migration-3.sql` devient la migration 3, en une fois, à l'étape 12. Une sauvegarde en version 1 ou 2 s'importe et passe par elle ; un ancien goûter y reste un goûter.
- **D16** La bibliothèque vit dans le Cache `kcal-recettes`, comme le pack : textes, adresses des photos et traductions. Elle se lit en mémoire dès qu'une recherche, une carte du journal ou l'onglet en a besoin, et se calcule en moins de 300 ms. La base n'en garde que le numéro ; pour une recette modifiée, son titre, ses lignes et ses minutes ; jamais ses étapes ni sa photo. Cache perdu, tout se recharge avec le réseau.
- **D17** L'export est la base (D6) : il contient en plus frigo, placards, étoiles et mes recettes. Aucun texte de la bibliothèque, aucune image, aucune photo de frigo.

```
src/core/     jauge, décomposition, familles, catégories, saison, low FODMAP, faisabilité, analyse : fonctions pures
src/recipes/  lecture de TheMealDB, Cache, tables          data/      ingredients.csv, recettes.csv
scripts/      build-recettes.ts (npm run recettes), maquettes.ts (npm run maquettes)
public/       recettes.json : les deux tables et les trois listes, 150 Ko environ, en cache dès l'installation ; manrope.woff2
```

Aucune bibliothèque de plus. Le service worker garde l'appli, Ciqual et `recettes.json` ; il ne touche pas aux images des autres sites. Une liste charge ses images à l'approche (`loading="lazy"`, taille fixée).

|`reference/`|Usage|Étape|
|---|---|---|
|`decomposer.mjs`, `decomposer.cas.json`|Décomposer un emballage, à porter en TypeScript ; quatre vrais plats et leur résultat|12|
|`migration-3.sql`|La base en version 3, essayée sur le schéma de la V1|12|
|`ia/`|Consignes et schémas : frigo, lien, traduction|14, 16|
|`saisons.json`|Mois de pleine saison de 75 fruits et légumes|15|
|`fodmap.csv`, `echanges.csv`|275 aliments admis, plafonnés ou écartés, avec leurs sources ; treize échanges|15|
|`familles.mjs`|Familles des aliments Ciqual et des produits, à porter en TypeScript|12|

## 14. États vides et erreurs

|Écran|Situation|Texte|Actions|Étape|
|---|---|---|---|---|
|Accueil|Section du moment vide|« Rien noté »|« Ajouter », « Recettes sous 920 kcal »|11|
|Accueil|Sans cible|Jauge vide, « 633 kcal mangées »|« Choisir mes cibles »|11|
|Repas|Emballage, sans réseau|« Tel quel pour l'instant. »|« Décomposer », dès que le réseau revient|12|
|Repas|Emballage pas décomposable|« Sa liste d'ingrédients ne suffit pas. »|« Détailler avec Claude »|12|
|Recettes|Première fois, sans réseau|« Les recettes se chargent une fois, avec du réseau. »|« Réessayer », « Créer une recette »|14|
|Recettes|Chargement|« Les recettes arrivent : 12 lettres sur 26. »|—|14|
|Recettes|Rien trouvé|« Rien pour “blanquette”. »|« Coller un lien », « Enlever les filtres »|15|
|Recette|Étapes, sans clé|« En anglais. Avec ta clé Claude, elles se traduisent. »|« Ouvrir Réglages »|14|
|Recette|Lien, sans clé|« Ajoute ta clé pour lire une page. »|« Ouvrir Réglages », « Créer à la main »|14|
|Recettes|Low FODMAP, aucune telle quelle|« Aucune telle quelle. »|La suite de la liste : « En changeant 1 à 3 choses »|15|
|Frigo|Sans clé ou sans réseau|« Sans Claude, compose ta liste. »|« Ajouter un aliment »|16|
|Frigo|Rien reconnu|Le message de Claude, sinon « Rien reconnu sur cette photo. »|« Reprendre une photo », « Ajouter un aliment »|16|
|Frigo|Aucune recette|« Rien de faisable avec ça. »|« Compléter mes placards », « Enlever les filtres »|16|
|Analyse|Pas assez de jours|« Encore 2 jours complets pour voir ton style. »|—|17|
|Analyse|Trop de plats pas détaillés|« 48 % de tes calories viennent de plats pas détaillés. »|« Voir ces repas »|17|

Le ton de la partie 16 du PRD v1 vaut partout : ni félicitation, ni reproche. Une piste n'encourage jamais à sauter un repas ni à descendre sous une cible.

## 15. Étapes et recette finale

Sept étapes, dans l'ordre, chacune vérifiée avant la suivante. Essais communs de la V1, en clair, plus le contrôle d'image de la partie 4 pour chaque écran qui a sa maquette. Un bouton dont l'écran n'existe pas encore ne s'affiche pas.

### Étape 11 : l'habillage et la journée

**Contenu** : E1 à E6, J6, J7, J9, J11, J16, J22, J24 à J27, J31 à J34.

**Ordre** : jetons et police, `npm run maquettes` et le décor, composants du kit, accueil, puis tous les écrans de la V1.

**Vérifie** : exemples J6, J31 à J33 ; aucune couleur écrite hors de `theme.css` ; les neuf écrans de la journée comparés à leur maquette ; chaque écran de la V1 regardé, plein et vide, à 320 px et en texte à 200 % ; une base V1 avec des goûters ouverte sans qu'un jour passé change.

### Étape 12 : un plat, ses aliments

**Contenu** : J3, J4, J12, J35 à J37, A10, A11, A17, A18, A20, P3, P10, P13, P14, S17, D14.

**Ordre** : migration 3, familles et pack reconstruit d'abord ; puis la décomposition ; puis les écrans.

**Vérifie** : `decomposer.cas.json` rejoué à l'identique ; `familles.mjs` sur les 3 484 aliments ; pack sous 15 Mo, recherche toujours sous 100 ms ; exemples J3, J36, A18, P13 ; une sauvegarde de chaque version importée ; un plat scanné en ligne, sans réseau, puis rescanné ; retour à l'étiquette et inversement, une salade ajoutée entre les deux ; une liste arrivée le lendemain ne change rien ; un repas noté tel quel, puis groupé.

### Étape 13 : les images

**Contenu** : A19, D12, D15.

**Vérifie** : image absente, abîmée, lente, réseau coupé ; 50 Mo dépassés ; aucun décalage de l'écran quand une image arrive.

### Étape 14 : la bibliothèque

**Contenu** : R4, R7 à R14, R23, I21, I22, D16, D17.

**Ordre** : les fonctions de R10, `npm run recettes`, les deux tables, puis les écrans. Les tables se remplissent par lots d'une centaine de lignes ; un second agent relit chaque lot, et R9 contrôle tout.

**Vérifie** : 700 recettes affichées au moins ; l'exemple de R10 ; vingt plats présents aussi dans Ciqual, à 25 % près pour 100 g ; chargement coupé puis repris ; onglet entier sans réseau ; lien lu, refusé, sans recette ; aucun texte ni photo de TheMealDB dans le dépôt, la construction ou l'export.

### Étape 15 : catégories, saison, low FODMAP

**Contenu** : R15 à R22.

**Vérifie** : chaque catégorie sur trois recettes refaites à la main ; aucune recette « Low FODMAP » avec ail, oignon, échalote ou poireau, sur les 790 ; un ingrédient inventé refusé ; versions adaptées en un, deux et trois changements ; saison des douze mois ; un filtre qui ne laisse rien.

### Étape 16 : le frigo

**Contenu** : F1 à F8, I2, I20.

**Vérifie** : réponses types, avec un cadre hors de l'image, retourné, vide ; étiquettes sans chevauchement avec trente aliments ; manquants comptés avec et sans placards ; scan sans réseau ; liste composée à la main ; frigo gardé après un export et un import.

### Étape 17 : l'analyse

**Contenu** : S16, S18 à S23, D8.

**Vérifie** : exemples S18 à S23 ; cinq semaines types, une par style ; semaine incomplète ; plats pas détaillés ; pistes avec et sans low FODMAP ; « Corps » identique à Progrès.

### Recette finale, par l'utilisateur sur son iPhone

- [ ] L'appli est claire, même quand l'iPhone est en sombre.
- [ ] Le matin en beurre, midi en bleu ciel, le soir en lavande ; ce qui reste est vide.
- [ ] En faisant défiler, les calories et les trois macros restantes restent en haut.
- [ ] Au-delà du budget, la fin de la jauge est hachurée et le mot « de trop » apparaît.
- [ ] « moussaka » s'ajoute avec ses aliments ; le journal n'en montre qu'une ligne, avec son total.
- [ ] Changer le bœuf refait le total ; ajouter une salade la met dans le même groupe.
- [ ] Un plat préparé scanné se décompose, ou se note à la part.
- [ ] L'emballage d'un produit s'affiche ; en mode avion, les images déjà vues sont là.
- [ ] L'onglet Recettes propose des plats de saison, avec calories et catégories.
- [ ] « Low FODMAP strict » : ni ail ni oignon dans dix recettes ouvertes au hasard.
- [ ] Un lien de Marmiton donne une recette, ses poids et ses calories.
- [ ] Le frigo photographié donne une liste juste à deux aliments près, et des recettes faisables.
- [ ] Après une semaine notée, Analyse donne un style et deux pistes.
- [ ] Une sauvegarde de la V1 s'importe ; aucun jour passé n'a changé.

## 16. À lever, hors périmètre, décisions

|Étape|À lever|Réussi si|Sinon|
|---|---|---|---|
|11|Manrope avec les grandes tailles de texte d'iOS|Tout tient à 200 %|Police système, mêmes graisses|
|13|Images gardées sur l'iPhone|Encore là après deux jours|20 Mo au plus, et le dessin|
|14|Calories des recettes|Vingt plats à 25 % près de Ciqual|Revoir portions et codes ; masquer ce qui reste faux|
|14|`web_fetch` sur Marmiton, 750g et CuisineAZ, dont le `robots.txt` n'exclut pas la lecture des recettes|Trois pages sur quatre lues|Coller la liste d'ingrédients dans le même écran|
|15|Seuils des catégories|De 30 à 450 recettes chacune|Bouger le seuil, et le dire ici|
|16|Cadres de Claude sur une vraie photo|Huit sur dix au bon endroit|La liste seule, sans cadres|
|16|Coût d'un scan|0,03 $ par photo|Une seule photo, plus petite|
|17|Familles des produits réels|60 % des calories classées sur une vraie semaine|Demander la famille à l'ajout d'un plat|

**Hors périmètre** : thème sombre, recettes inventées par Claude, menus de la semaine, liste de courses, quantités et dates de péremption du frigo, lecture directe de Marmiton (ni API, ni accès depuis une page web), App Store, et tout ce qu'écarte le PRD v1.

|Décision prise|Par défaut|Sinon|
|---|---|---|
|Goûter|Dans Midi, de 11 h à 17 h|Changer les deux heures de J6|
|Couleur des lipides|Noisette : la lavande est au soir, l'orange aux boutons|Un autre pastel, dans `kit.mjs`|
|Version low FODMAP d'une recette (R17)|Oui, à part et signalée|Ne garder que R16 : une quinzaine de recettes|
|« Coller un lien » (R13)|Oui : le seul moyen d'avoir une recette de Marmiton|Le retirer, avec I22|
|Emballage scanné|Décomposé dès que c'est fiable, l'étiquette à un geste|L'inverse : tel quel, et « Décomposer » dans « ⋯ »|
|Icône de l'appli|Inchangée|La redessiner en pastel|
|Clé de test de TheMealDB|Oui : usage personnel, hors magasin d'applis|Leur clé de soutien|
|Images des maquettes|Dans le dépôt, sauf celles qui montrent des photos de TheMealDB : il est public|Les y remettre avec leur accord : [LISEZMOI.md](maquettes/LISEZMOI.md), « Crédits »|

## 17. Prompt de lancement

À coller dans Claude Code, ouvert à la racine du projet.

```
Implémente la V2 de KCalculator selon doc/specs/v2/PRD v2 evolutions.md.

1. Lis CLAUDE.md, PROGRESS.md, doc/specs/PRD v1.md, puis ce document en entier et doc/specs/v2/reference/.
2. Fusionne les deux PRD dans doc/specs/PRD v2.md : règles réécrites à leur place, nouvelles règles et étapes 11 à 17
   ajoutées, rien de perdu. npm run regles doit passer.
3. Suis « Implémenter une spec » de CLAUDE.md, étape par étape, de 11 à 17. Pose les fondations toi-même : jetons,
   composants du kit, migration 3, décor des maquettes.
4. Compare chaque écran à sa maquette avec npm run maquettes, et regarde-le.
5. Un blocage : applique le repli de la partie 16, note-le dans PROGRESS.md, continue.
6. À la fin : npm run verif, la recette finale de la partie 15 et la liste des écarts.

Ce qui demande un compte, un mot de passe, une clé ou un paiement, c'est moi qui le fais.
```

## 18. Sources

Pages et données lues le 25 décembre 2026.

- Références visuelles de l'utilisateur, sur Dribbble : jauge https://dribbble.com/shots/28009567 ; photos https://dribbble.com/shots/27591489 ; frigo https://dribbble.com/shots/27010637 ; recettes et catégories https://dribbble.com/shots/27550673 ; couleurs https://dribbble.com/shots/26898732. Ni marque, ni texte, ni dessin n'en est repris.
- TheMealDB : https://www.themealdb.com/api.php et https://www.themealdb.com/terms_of_use.php
- Open Food Facts : https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/ ; groupes d'aliments, https://static.openfoodfacts.org/data/taxonomies/food_groups.json
- Saisons, Ademe : https://impactco2.fr/doc/api
- Repères : PNNS 5, 2026-2030, https://www.reseau-national-nutrition-sante.fr/UserFiles/File/s-informer/politique-sante-publique/programme-national-nutrition-sante-5-2026-2030.pdf ; recommandations pour les professionnels, dont « 3 portions de légumes et 2 fruits », https://www.mangerbouger.fr/content/show/1597/file/L%E2%80%99essentiel%20des%20recommandations%20alimentaires.pdf ; portions, HCSP 2017, https://www.hcsp.fr/Explore.cgi/Telecharger?NomFichier=hcspa20170216_reperesalimentairesactua2017.pdf
- MEDAS, les 14 critères méditerranéens : https://doi.org/10.1371/journal.pone.0043134
- Styles : groupes d'EPIC-Oxford, https://doi.org/10.3390/nu11040824. Flexitarien et carné n'ont pas de définition officielle : les seuils de S21 sont les nôtres
- Densité énergétique : https://doi.org/10.3390/nu13020682
- « Riche en protéines », « source de fibres » : règlement CE 1924/2006, https://eur-lex.europa.eu/legal-content/FR/TXT/HTML/?uri=CELEX:02006R1924-20141213. Il vise les emballages ; ici, il sert de convention
- Low FODMAP : pages publiques de Monash University, https://www.monashfodmap.com/about-fodmap-and-ibs/high-and-low-fodmap-foods/ et https://www.monashfodmap.com/blog/cooking-with-onion-and-garlic-myths-and/ ; Cambridge University Hospitals, https://www.cuh.nhs.uk/patient-information/low-fodmap-diet-reducing-fermentable-carbohydrates-in-your-diet/ ; Gloucestershire Hospitals, https://www.gloshospitals.nhs.uk/documents/17364/Low_FODMAP_dietsheet_for_website_Feb2023_update.pdf ; Revue du Praticien, https://www.larevuedupraticien.fr/outil/regime-pauvre-en-fodmap-liste-non-exhaustive
- Claude : lecture d'une page, https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool ; réponses en JSON, https://platform.claude.com/docs/en/build-with-claude/structured-outputs ; cadres sur une image, https://platform.claude.com/docs/en/build-with-claude/vision-coordinates
- Manrope : https://fonts.google.com/specimen/Manrope
