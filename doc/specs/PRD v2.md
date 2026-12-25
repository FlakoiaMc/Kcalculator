# KCalculator : PRD v2

Brief d'exécution pour Claude Code. Version 2, 25 décembre 2026 : elle décrit l'appli telle qu'elle est construite.

**Depuis la version 1**, du même jour : les étapes 11 à 17. Les règles changées ont leur nouveau texte, sous le même numéro ; aucune n'est retirée. Le document d'origine : [PRD v2 evolutions.md](v2/PRD%20v2%20evolutions.md).

|Étape|Ce qu'elle apporte|
|---|---|
|11|**L'habillage et la journée** : pastel, clair seulement ; jauge à vingt blocs où ce qui reste est vide ; Matin, Midi, Soir ; un bandeau réduit qui garde calories et macros sous les yeux|
|12|**Un plat, ses aliments** : recherché, décrit, photographié ou scanné, un plat devient ses aliments en grammes dès que c'est possible ; sinon il se note tel quel|
|13|**Les images** : photo de l'emballage, aliment détouré, sinon le dessin actuel|
|14|**La bibliothèque de recettes** : 790 recettes gratuites, en français, calculées avec Ciqual, plus celles d'un lien collé|
|15|**Catégories, saison, low FODMAP** : calculées depuis la recette ; zéro ail, zéro oignon|
|16|**Le frigo** : une photo, ce qu'il contient, ce qu'on peut cuisiner|
|17|**L'analyse** : le style de l'assiette, neuf repères, deux pistes ; l'allaitement dans l'estimation|

**Avant**, dans la version 1 :

- **Étape 9**, après une seconde revue de Cal AI : un langage visuel (partie 6), l'accueil en pages, les cartes de repas (J25 à J28, J30), les listes et les dessins d'aliments (A14, A15), le premier lancement (C23, C24), le score du jour (S10), le détail du suivi du poids (S13 à S15), la base disparue (D13).
- **Étape 10**, après l'essai de l'utilisateur : une phrase tapée ou dictée, lue par Claude ou par l'appli (A16, I17), chaque photo vérifiée par une seconde lecture (I18), la dépense chez Claude (I19).
- **Retirés** à sa demande : séances de sport, eau, série de jours, jalons, photos de progression (partie 18). Ils ne reviennent pas.

Les règles d'avant sont corrigées là où la construction a montré mieux. Ce document change avec l'appli, dans le même commit.

## 1. En bref

KCalculator reprend en français les fonctions utiles de Cal AI, pour un seul utilisateur. C'est une PWA : une page web installée sur l'écran d'accueil de l'iPhone, en plein écran, qui marche sans réseau, sans compte, ni serveur, ni App Store. On y note ce qu'on mange ; elle affiche ce qu'il reste pour la journée, et chaque entrée se compose de lignes ajustables : un aliment, une quantité. Les valeurs viennent de la table Ciqual 2025, embarquée, des produits d'Open Food Facts et des aliments créés à la main ; le calcul se fait sur l'iPhone. Un plat devient ses aliments en grammes dès que c'est possible, qu'il soit cherché, décrit, photographié ou scanné. Une photo, une phrase ou un nom de recette passent par une IA qui rend des aliments et des grammes, jamais des calories. Un onglet propose 790 recettes gratuites, en français, calculées sur l'iPhone, avec leur saison et une version low FODMAP ; une photo du frigo dit lesquelles sont faisables. Les cibles se tapent à la main, se rangent en setups (sèche, maintien) ou sortent de l'Estimation, le calcul de la page KCalculator V1. Un score du jour, une courbe de poids, des moyennes et une analyse de l'assiette disent où on en est.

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
  M --> P["Score du jour, progrès"]
  S --> P
```

D'où vient un plat, et où il va :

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

Dix-sept étapes, construites en deux fois :

1. Une journée entière en français, sans réseau.
2. Installation, sauvegarde, mises à jour.
3. Codes-barres et produits.
4. Photo, phrase, étiquette.
5. Setups et estimation.
6. Recettes, favoris, copies.
7. Produits hors ligne : 50 000.
8. Poids et progrès.
9. Au plus près de Cal AI : visuels, premier lancement, score.
10. Revue de l'utilisateur : dictée sans Claude, photo vérifiée, dépense ; ce qui ne lui sert pas est retiré.
11. L'habillage et la journée : pastel, jauge à vingt blocs, Matin, Midi, Soir.
12. Un plat, ses aliments.
13. Les images : emballage, aliment détouré, sinon le dessin.
14. La bibliothèque de recettes.
15. Catégories, saison, low FODMAP.
16. Le frigo.
17. L'analyse : style de l'assiette, neuf repères, deux pistes ; l'allaitement dans l'estimation.

L'utilisateur n'essaie l'appli qu'une fois, à la fin, avec la recette de la partie 17.

## 2. Comment travailler avec ce document

Construis les étapes d'une traite, sans attendre l'utilisateur entre elles.

- Lis tout, puis pose en une seule fois les questions qui bloquent vraiment. Sans réponse, prends les choix par défaut de la partie 18 et avance.
- À chaque étape : tests des calculs, code, essais dans le navigateur, captures d'écran que tu regardes. L'étape est finie quand `npm run verif` passe. Fais alors un commit et note dans `PROGRESS.md` ce qui est fait, ce qui reste et les écarts.
- Une étape résiste après trois tentatives : applique le repli de la partie 18, note-le, passe à la suivante. Ne laisse jamais l'appli cassée entre deux commits.
- Session coupée ou contexte plein : reprends à `PROGRESS.md`.
- La pile, le modèle de données, les formules et les contrats sont décidés. Une meilleure idée va dans `PROGRESS.md`, pas dans le code.
- Arrête-toi seulement si une règle est impossible ou en contredit une autre, si une action coûte de l'argent, ou s'il faut un compte, un mot de passe ou une clé : l'utilisateur les saisit lui-même.
- À la fin : mets en ligne, donne l'adresse, la recette de la partie 17 et la liste des écarts.

`reference/`, rangé à côté de ce fichier, est en lecture seule. Node suffit : les fichiers Python se lisent, ils ne s'installent pas.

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

`v2/reference/`, pour les étapes 11 à 17, est aussi en lecture seule :

|`v2/reference/`|Usage|Étape|
|---|---|---|
|`decomposer.mjs`, `decomposer.cas.json`|Décomposer un emballage, à porter en TypeScript ; quatre vrais plats et leur résultat|12|
|`migration-3.sql`|La base en version 3, essayée sur le schéma de la V1|12|
|`ia/`|Consignes et schémas : frigo, lien, traduction|14, 16|
|`saisons.json`|Mois de pleine saison de 75 fruits et légumes|15|
|`fodmap.csv`, `echanges.csv`|279 aliments admis, plafonnés ou écartés, avec leurs sources ; treize échanges|15|
|`familles.mjs`|Familles des aliments Ciqual et des produits, à porter en TypeScript|12|

Les maquettes de la V2, leurs codes et leur contrôle : partie 6. Elles font foi pour l'habillage seulement : couleurs, tailles, espacements, place des éléments. Une fonction vue dans une maquette et absente de ce document n'existe pas.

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
9. Seuls sortent de l'iPhone un code-barres ou un nom cherché, une photo ou une phrase à analyser, une photo de frigo, l'adresse d'une recette, les étapes d'une recette à traduire. Charger une image dit à son site quel aliment s'affiche, rien d'autre.
10. Une étape à la fois, dans l'ordre : chacune laisse une appli qui marche.

## 4. Vocabulaire

Un mot, un sens : à gauche à l'écran, au milieu dans le code.

|À l'écran|Code|Sens|
|---|---|---|
|Entrée|`entry`|Une carte du journal : un jour, une heure, des lignes|
|Ligne|`entry_line`|Un aliment et sa quantité pour une portion, valeurs figées|
|Ma part|`portions`|Ce que j'ai mangé d'une entrée, en parts ou en grammes ; multiplie ses lignes|
|Aliment|`food`|Une fiche : valeurs pour 100 g, 100 ml ou 1 pièce. Un produit est un aliment avec code-barres|
|Mesure|`food_unit`|Équivalent propre à un aliment : 1 tomate = 120 g|
|Section|`meal`|Matin, Midi ou Soir. Remplace « repas » au sens de la V1 ; « un repas » désigne une entrée|
|Mes recettes|`recipe`|Les miennes, celles d'un lien ou d'un repas, celles de la bibliothèque que j'ai modifiées ; à l'écran, les étoilées aussi. Des lignes réutilisables, pour n portions|
|Bibliothèque|`library`|Les recettes de TheMealDB, gardées sur l'iPhone|
|Version low FODMAP|`swap`|Une recette dont quelques ingrédients sont retirés ou remplacés|
|Tel quel|—|Un plat en une seule ligne, faute de décomposition|
|Cible|`target`|Quatre nombres pour un jour : calories, protéines, glucides, lipides|
|Setup|`setup`|Des cibles nommées ; un seul est actif|
|Objectif|`goal`|L'un des six de la page V1 : un écart et des grammes par kilo|
|Estimation|`estimate`|Le calcul repris de la page V1 ; il propose une cible|
|Budget, reste|`budget`, `remaining`|Budget = cible + report. Reste = budget − mangé|
|« ≈ »|`needs_review`|Quantités de l'IA pas encore relues|
|« ? », à compléter|`unknown`|Valeurs inconnues|
|En attente|`pending`|Entrée sans ligne : analyse pas encore faite|
|Pesée|`weighing`|Un poids, un par jour|
|Repère|`guide`, `marker`|Une valeur conseillée à un adulte : fibres, sucres, sel d'un jour ; neuf familles sur une semaine. Ni cible, ni budget|
|Piste|`hint`|Une idée pour la suite, avec sa recette|
|Famille|`family`|Le groupe d'un aliment : légume, poisson, volaille…|
|Frigo, placards|`stock`|Ce qu'il y a à la maison ; les placards ne manquent jamais|
|Score du jour|`score`|De 0 à 100, d'après les cibles et les repères|
|Dessin|`emoji`|L'émoji qui représente un aliment, quand il n'a pas d'image|
|Jeton|`token`|Un code du design : une couleur, une taille, un rayon|
|Vérification|`check`|La seconde lecture d'une photo par Claude|
|Dépense|`ai_call`|Ce qu'un appel à Claude a coûté|

## 5. Ce qu'on reprend de Cal AI

On garde ce qui sert un utilisateur seul. La disposition des écrans s'inspire de Cal AI ; ni sa marque, ni ses textes, ni ses dessins n'entrent dans l'appli.

|Fonction de Cal AI|Décision|Dans KCalculator|Étape|
|---|---|---|---|
|Calories et macros restantes|Garder|Bascule reste ou mangé, J11|1|
|Journal du jour|Améliorer|Rangé en trois sections, J9|1, 11|
|Bouton + unique|Améliorer|Une feuille pour tout, partie 6|1|
|Recherche|Adapter|Ciqual, hors ligne, fautes tolérées, A8|1|
|Aliments récents|Garder|« Déjà utilisés », A10|1|
|Plat à ingrédients|Améliorer|Chaque ligne porte ses macros, J1 ; un plat devient ses aliments, A17|1, 12|
|Compteur de portions|Garder|« Ma part », en parts ou en grammes, J3|1, 12|
|Heure de l'entrée|Garder|Jour et section aussi, J7|1|
|Noter à nouveau, supprimer|Garder|Avec annulation, J15 et J18|1|
|Aliment créé à la main|Adapter|Pour 100 g, 100 ml ou 1 pièce, A12|1|
|Cibles nutritionnelles|Améliorer|Quatre nombres liés, C1|1|
|Dictée|Améliorer|Siri, par le micro du clavier ; la phrase est lue par Claude ou par l'appli, A16 et I17|10|
|Clair ou sombre|Écarter|Toujours clair, E1|11|
|Code-barres|Adapter|Produits français, gardés, P3|3|
|Produit introuvable|Améliorer|Ligne à compléter, P7 et P8|3|
|Photo du plat|Améliorer|Lue, puis vérifiée ; grammes de l'IA, calories de la base, I5 et I18|4, 10|
|Photothèque et flash|Garder|Appareil photo d'iOS, I5|4|
|Description, nom de recette|Adapter|« Décrire » et « Détailler avec Claude », I4|4|
|Carte en cours d'analyse|Améliorer|Attend sans réseau, reprend seule, I12|4|
|Correction par texte|Améliorer|Différences montrées avant, I14|4|
|Ingrédients cachés|Adapter|Lignes « supposées », I9|4|
|Étiquette nutritionnelle|Adapter|Étiquette française, sel, I15|4|
|Changer les calories d'un plat|Améliorer|Change les portions, J20|4|
|Toucher une macro|Adapter|Part de chaque ligne, J21|4|
|Génération des cibles|Améliorer|« Estimer mes calories », C9|5|
|Repas enregistrés, recettes|Améliorer|Portions et poids cuit, R1|6|
|Aliments enregistrés|Garder|Favoris, R6|6|
|Couleurs du bandeau|Adapter|Un anneau par jour, sans rouge, J24|8|
|Poids, courbe, poids visé, IMC|Améliorer|S1 et S2 ; IMC situé, S24 ; objectif en masse grasse, S25|8, 17|
|Moyennes par période|Garder|7, 30 et 90 jours, S3|8|
|Brûlé contre mangé|Adapter|Mangé contre budget, S4 et S15|8, 9|
|Fibres, sucres, sodium|Adapter|Fibres, sucres, sel, face à un repère, J23|8|
|Report des calories|Garder|Éteint par défaut, C21|8|
|Accueil en pages à balayer, anneaux à pictogrammes|Adapter|Deux pages, J25 et J26|9|
|Cartes de repas avec photo|Améliorer|Sans photo, celle de la recette, de l'emballage ou des aliments, J27 et A19|9, 13|
|Aliments, repas et recettes enregistrés, en listes|Adapter|Récents, Favoris, Recettes, Mes aliments, A14|9|
|Questionnaire d'entrée, une trentaine d'écrans|Adapter|Sept questions, qui se passent, C23|9|
|Score santé|Adapter|Score du jour, calculé sur l'iPhone et expliqué, S10|9|
|Historique du poids, variations, périodes|Garder|S13 et S14|9|
|Barres empilées par macro|Adapter|Face au budget, S15|9|
|Séances, sport réintégré|Écarter|Le sport compte dans l'estimation (C12), pas au jour le jour|—|
|Eau, série de jours, badges, photos de progression|Écarter|L'utilisateur n'en veut pas|—|
|Date estimée du poids visé|Écarter|Prédiction sans formule fiable|—|
|Rapport PDF, partage, groupes|Écarter|Un seul utilisateur|—|
|Apple Santé, pas, widget, montre|Écarter|Une page web n'y a pas accès ; l'API de Whoop, elle, demande un serveur|—|
|Rappels|Écarter|Ils demandent un serveur|—|
|Compte, abonnement, parrainage|Écarter|Pas de serveur|—|

## 6. Écrans et gestes

Tout part de l'accueil : un grand chiffre, le journal, un bouton +.

Quatre onglets : Accueil, Recettes, Analyse, Réglages, et le bouton + sur chacun. Ajouter, Copier vers, Portion, Corriger, Score du jour et Filtres sont des feuilles ; les autres écrans se poussent. Toucher l'addition sous le grand chiffre ouvre Cibles.

### Langage visuel

L'accueil est le modèle : tout écran doit sembler venir de la même appli.

|Élément|Règle|
|---|---|
|Fond et cartes|Crème, une lueur pêche en haut des onglets ; cartes blanches, coins de 26 px, ombre douce|
|Nombre clé|Énorme et très gras ; son nom dessous, petit. Une phrase n'est jamais l'information principale|
|Anneau|Mangé ÷ budget, un pictogramme au centre ; il se remplit à l'ouverture, en une seconde, les trois macros l'une après l'autre. Sans cible ou sans valeur connue, vide|
|Courbe|Trait lissé qui passe par chaque mesure, aplat en dégradé, filets en pointillés, un seul point : le dernier, plus celui qu'on touche|
|Orange plein|Une seule fois par écran : l'action principale. Le + reste orange partout|
|Pictogrammes|Flamme, pilon, épi, avocat, feuille, cube, salière, tracés pour l'appli. Le mot est toujours écrit à côté|
|Choix courts|Deux à quatre segments ; des tuiles pour les façons de noter ; une icône dans un rond en tête de rangée|
|Mouvement|Un anneau se remplit, une carte s'enfonce sous le doigt. Rien si iOS réduit les animations|
|Vide|La carte est là, avec son action ; jamais une phrase seule au milieu de l'écran|

Macros dans l'ordre protéines, glucides, lipides.

Le design est validé. Il se reprend tel quel : les codes ci-dessous, les images des maquettes, et un contrôle qui compare les deux.

### Maquettes

Vingt-sept images de 780 × 1 688, soit deux fois un écran de 390 × 844, dans `v2/maquettes/captures/`. La page du même nom, dans `v2/maquettes/ecrans/`, s'ouvre dans un navigateur et donne chaque mesure.

|Écran|Image|Règles|
|---|---|---|
|Accueil|[Main](v2/maquettes/captures/Main.webp)|J24, J26, J32|
|Accueil, seconde page|[Accueil-reperes](v2/maquettes/captures/Accueil-reperes.webp)|J23, J25, S10|
|Accueil défilé|[Accueil-journal](v2/maquettes/captures/Accueil-journal.webp), [Journal-soir](v2/maquettes/captures/Journal-soir.webp)|J9, J27, J33, J34|
|Budget dépassé|[Accueil-depasse](v2/maquettes/captures/Accueil-depasse.webp), [Journal-depasse](v2/maquettes/captures/Journal-depasse.webp)|E4, J32, J33|
|Jauge, trois états|[Jauge-reste](v2/maquettes/captures/Jauge-reste.webp), [Jauge-soir](v2/maquettes/captures/Jauge-soir.webp), [Jauge-trop](v2/maquettes/captures/Jauge-trop.webp)|J32|
|Ajouter|[Ajouter](v2/maquettes/captures/Ajouter.webp), [Ajouter-plat](v2/maquettes/captures/Ajouter-plat.webp)|J31, A10, A11, A18|
|Repas ouvert|[Repas](v2/maquettes/captures/Repas.webp), [Repas-aliments](v2/maquettes/captures/Repas-aliments.webp)|J3, J35, J36, A17|
|Plat noté tel quel|[Tel-quel](v2/maquettes/captures/Tel-quel.webp)|J4, A20|
|Recettes|[Recettes](v2/maquettes/captures/Recettes.webp), [Recettes-envies](v2/maquettes/captures/Recettes-envies.webp)|R7, R18, R22|
|Filtres et résultats|[Filtres](v2/maquettes/captures/Filtres.webp), [Recherche](v2/maquettes/captures/Recherche.webp)|R19 à R21|
|Fiche recette|[Recette](v2/maquettes/captures/Recette.webp), [Recette-adaptee](v2/maquettes/captures/Recette-adaptee.webp)|R11, R17|
|Contrôle low FODMAP|[LowFODMAP](v2/maquettes/captures/LowFODMAP.webp)|R16|
|Frigo|[Frigo](v2/maquettes/captures/Frigo.webp), [Frigo-contenu](v2/maquettes/captures/Frigo-contenu.webp), [Frigo-recettes](v2/maquettes/captures/Frigo-recettes.webp)|F1 à F8|
|Analyse|[Analyse](v2/maquettes/captures/Analyse.webp), [Analyse-reperes](v2/maquettes/captures/Analyse-reperes.webp)|S16 à S23|
|Palette|[Palette](v2/maquettes/captures/Palette.webp)|E2, E3|

Quatre planches les rassemblent, à côté des images : `planche-1-jour`, `planche-2-recettes`, `planche-3-frigo-analyse`, `planche-4-jauge-depassement`. Le dépôt est public : les images qui montrent des photos de TheMealDB, planches comprises, restent sur le PC ([LISEZMOI.md](v2/maquettes/LISEZMOI.md), « Crédits »).

### Couleurs

Les jetons sont dans [jetons.css](v2/maquettes/jetons.css), prêt à reprendre dans `src/ui/theme.css`, et dans [jetons.json](v2/maquettes/jetons.json), que lisent les essais. Les tableaux ci-dessous disent à quoi chacun sert ; en cas d'écart, `jetons.json` fait foi.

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
2. **Même journée** : [decor.json](v2/maquettes/decor.json) remplit la base des essais avec les repas des maquettes. L'appli affiche alors les mêmes chiffres : 920 kcal restantes, 577 avec la moussaka, 120 de trop avec le burrito. Une marge haute de 54 px remplace l'encoche.
3. **Même écran** : `npm run maquettes -- <motif>`, à écrire à l'étape 11, photographie l'appli dans ce décor, chaque capture sous le nom de sa maquette, puis lance [comparer.mjs](v2/maquettes/source/comparer.mjs), déjà écrit : maquette, appli et écart côte à côte, classés du plus différent au plus proche.

Un écran se regarde toujours. Au-delà de 5 % d'écart, il se corrige, ou la raison va dans `PROGRESS.md`. Dans Recettes, Frigo et Analyse, les chiffres des maquettes sont des exemples : on y compare la disposition et les couleurs.

Changer une maquette : modifier `v2/maquettes/source/`, puis `node doc/specs/v2/maquettes/source/construire.mjs --captures`, qui refait pages, images, planches et jetons en dix secondes.

Ce que les maquettes ne montrent pas, et qui reste, à sa place, avec les mêmes codes :

|Où|Ce qui reste|
|---|---|
|Accueil|Calendrier au toucher du titre, semaine à balayer (J10), « ⋯ » du jour, addition qui ouvre Cibles, bascule reste ou mangé (J11), report (C21), lignes à compléter, repas en attente, recalcul proposé (C22)|
|Journal|Appui long, « Noter à nouveau », « Copier vers… », « ≈ », « au moins » et « au plus », « Annuler » (J15 à J19, J22)|
|Ajouter|« Décrire », « Lire la phrase », « Détailler avec Claude », produits en ligne, « Créer » (A12, A16, I4, I17, P9)|
|Repas ouvert|Fibres, sucres et sel (J23), part des calories (J28), changer les calories (J20), part de chaque ligne (J21), « Corriger », « C'est bon », « Vérifié par Claude » (I9, I14, I18)|
|Écrans entiers|Aliment, Cibles, Setups, Estimation, Scanner, Étiquette, édition d'une recette, Copier vers, Score du jour, Pesées, Installer, Premier lancement, Réglages|

### Étape 11

- **E1** L'appli est toujours claire. Un seul écran est sombre, d'un bord à l'autre : le scanner, où l'on regarde une image ; son fond est l'encre, ses mots le crème. `color-scheme: light`, une seule `theme-color`, `#FAF7F2`, manifeste compris. Le bloc sombre de `theme.css`, ses essais et ses captures disparaissent.
- **E2** Couleurs, textes, rayons et ombres viennent des jetons, jamais d'une valeur écrite dans un composant. Un écran sans maquette garde sa disposition de la V1 et prend ces jetons.
- **E3** Une couleur, un sens : matin beurre, midi ciel, soir lavande ; protéines rose, glucides sauge, lipides noisette ; repères et score gris. L'orange est réservé aux actions : le +, le bouton principal, l'appareil photo du frigo. La sauge dit aussi « dans le budget », « atteint » et « oui » : interrupteur allumé, différence cochée, cadre du scanner qui vient de lire un code. Derrière une photo, un pastel ne veut rien dire.
- **E4** Ce qui reste est vide, cerné d'un trait, sans couleur. Ce qui dépasse est hachuré, et le mot « de trop » l'accompagne : blocs de la jauge et du bandeau, filet et anneau d'une macro, anneau d'un jour, barre d'un jour ou d'une semaine dans le diagramme des calories. Jamais de rouge.
- **E5** Manrope est embarquée : un fichier variable, graisses 500 à 800, 25 Ko, licence OFL. La taille suit le réglage d'iOS : `font: -apple-system-body`, puis `font-family`. Les écrans tiennent à 320 px et en texte à 200 %.
- **E6** La barre d'onglets porte Accueil, Recettes, Analyse, Réglages ; le + est à côté, sur chacun (J30). Ses noms gardent leur taille quand le texte grossit, comme dans une barre d'iOS.

### Se tenir comme une appli

Sur iPhone :

- `display: standalone`, `viewport-fit=cover`, marges `env(safe-area-inset-*)`, `overscroll-behavior: none`. Icône `apple-touch-icon` de 180 pixels : un K `#ff6b00` sur `#09090b`.
- Champs en 16 px au moins, sinon Safari zoome. `inputmode="decimal"` pour les quantités. Le clavier s'ouvre dans le geste qui ouvre la feuille.
- Appui long et balayage en événements `pointer`, avec `-webkit-touch-callout: none` et `user-select: none`. Chaque action cachée existe aussi dans un menu visible.
- L'adresse ne change jamais : la pile d'écrans vit dans `zustand`, avec `history.pushState` pour le geste retour. En changer peut couper l'accès à la caméra.

### Les écrans

|Écran|De haut en bas|Étape|
|---|---|---|
|Accueil|Jour ; bandeau de sept jours, un anneau autour de chacun ; deux pages à balayer : la jauge, l'addition « 1 961 − 633 » et les trois macros ; le score, fibres, sucres et sel ; trois sections, Matin, Midi, Soir, et leurs repas en cartes ; bouton +. Défilé, un bandeau réduit reste en haut|1, 9, 11|
|Ajouter|Matin, Midi, Soir ; champ, clavier ouvert ; cinq tuiles : Photo sur deux colonnes, Code-barres, puis Étiquette, Photothèque, Décrire ; « Copier d'hier » ; quatre listes, ou les résultats en deux groupes, « Aliment par aliment », « Aliments et produits » ; « Créer » ; en bas, « 3 aliments · 396 kcal » et « Terminé »|1, 9, 11, 12|
|Repas ouvert|Son image ; nom ; section, heure, jour, marque ; calories ; macros et leur part ; « Ma part » ; « Dans ma part » ou « Pour 100 g » ; ses aliments, − et + sur chacun, « Ajouter un aliment » ; « Enregistrer comme recette » ; fibres, sucres, sel ; l'image défilée, une barre garde la vignette, le nom et les calories ; en bas, « Noter à nouveau » ou « Corriger », « Terminé » ou « C'est bon »|1, 9, 12|
|Aliment|Calories et macros en tête ; nom ; base ; quatre valeurs ; mesure|1|
|Cibles|Calories et barre des trois macros ; quatre champs, ligne d'aide, « Enregistrer »|1|
|Réglages|Cibles et objectif ; report (8) ; export, import ; stockage ; Claude : clé (4), dépense, deux options (10), modèles ; sources ; version|2|
|Installer|Vu dans Safari seulement : « Partager », « Sur l'écran d'accueil », « Ajouter », avec un dessin par geste|2|
|Scanner|Caméra sur tout l'écran ; cadre ; « Prendre le code en photo » ; « Taper le code »|3|
|Setups|Recherche ; setups, l'actif en tête ; six objectifs|5|
|Estimation|Corps, dont « J'allaite » pour une femme (C25) ; semaine type ; objectif ; « Voir le calcul » ; résultat fixe en bas avec « Utiliser », « Ajuster », « Fermer »|5|
|Recette, à modifier|Nom ; lignes ; portions ; poids cuit ; valeurs par portion|6|
|Copier vers|Calendrier à choix multiple ; nombre d'entrées|6|
|Analyse, « Corps »|Poids, ou masse grasse ; IMC sur son échelle ; courbe, période et variations ; pesées|8, 9, 17|
|Analyse, « Assiette »|La période, le style et ses repères ; d'où viennent les protéines ; trois curseurs ; calories par jour face au budget ; macros en moyenne face à la cible|8, 9, 17|
|Repères|Deux pistes au plus ; les neuf repères, les atteints d'abord|17|
|Recettes|Recherche et filtres ; « Scanner mon frigo » ; de saison ; huit envies ; une rangée de recettes. L'étoile ouvre « Mes recettes »|14, 15|
|Filtres|« Low FODMAP strict », catégories, temps, « Tient dans ce qu'il me reste », de saison, frigo ; « Voir 12 recettes »|15|
|Fiche recette|Photo, nom, minutes, portions, source ; catégories ; calories et macros d'une part ; ingrédients ou étapes ; « Ajouter au soir » et ce qu'il restera|14|
|Contrôle low FODMAP|« 7 sur 7 », ingrédient par ingrédient ; toujours écartés ; « Modifier »|15|
|Coller un lien|L'adresse ; la recette lue, portions et poids à corriger ; « Enregistrer »|14|
|Frigo|La photo et ses cadres ; ce qui a été vu ; les placards ; les recettes faisables|16|
|Premier lancement|« Bienvenue » ; sept questions, une par écran ; « Ton plan » ; « Passer » partout|9|
|Score du jour|Le score ; une rangée par part, sa barre et ses points ; le barème, replié|9|
|Décrire|À la place de la recherche, un grand champ, au clavier ou au micro ; « Améliorer avec Claude » ; « Revenir à la recherche » ; en bas, « Détailler avec Claude » ou « Lire la phrase »|10|
|Pesées|La dernière en grand, son jour, sa masse grasse, l'écart depuis la première ; « Ajouter une pesée » ; l'objectif, en poids ou en masse grasse ; les pesées par mois, à corriger ou supprimer|9, 17|

### Les gestes

Au plus, depuis l'accueil, frappe non comptée :

|Façon de noter|Gestes|Détail|Étape|
|---|---|---|---|
|Copier tout hier|1|Bouton du jour vide ; sinon 2, par +|1|
|Noter à nouveau|2|Appui long, « Noter à nouveau »|1|
|Un aliment, ou un plat aliment par aliment|3|+, + de la ligne, « Terminé »|1, 12|
|Trois aliments d'un repas|5|+, trois fois + de la ligne, « Terminé »|1|
|Code-barres|3|+, Code-barres, « Ajouter » ; un de plus au premier scan de chaque ouverture, P1|3|
|Photo|4|+, Photo, déclencher, « Utiliser la photo »|4|
|Phrase ou nom de recette|2|+, « Détailler avec Claude »|4|
|Étiquette|5|+, Étiquette, déclencher, « Utiliser la photo », confirmer|4|
|Phrase dictée|4|+, Décrire, le micro du clavier, « Détailler avec Claude » ou « Lire la phrase »|10|
|Recette|3|Comme un aliment ; depuis l'onglet, Recettes, la recette, « Ajouter au soir »|6, 14|
|Se peser|3|Analyse, « Peser », « Enregistrer »|8, 17|

### États vides, avertissements et erreurs

|Écran|Situation|Texte|Actions|Étape|
|---|---|---|---|---|
|Accueil|Section du moment vide|« Rien noté »|« Ajouter », « Recettes sous 920 kcal » ; au-dessus des sections, « Copier d'hier », si le jour est vide et la veille non|1, 11|
|Accueil|Sans cible|Jauge vide, « 633 kcal mangées »|« Choisir mes cibles »|1, 11|
|Accueil|Budget dépassé|« 120 kcal de trop »|—|1, 11|
|Accueil|Valeur inconnue|« au plus 1 895 »|Ouvrir la ligne « ? »|1|
|Ajouter|Rien trouvé|« Rien pour “quinoua”. »|« Créer “quinoua” »|1|
|Cibles|P et L trop hauts|« 107 kcal de trop : retire 27 g de protéines ou 12 g de lipides. »|« Enregistrer » grisé|1|
|Réglages|Import refusé|« Ce fichier n'est pas une sauvegarde KCalculator. Rien n'a changé. »|« Choisir un autre fichier »|2|
|Réglages|Sauvegarde ancienne|« Dernière sauvegarde il y a 34 jours. »|« Exporter »|2|
|Partout|Nouvelle version|« Nouvelle version prête. »|« Recharger »|2|
|Partout|Deux fenêtres|« KCalculator est déjà ouverte ailleurs. »|« Réessayer »|2|
|Scanner|Caméra refusée|« Pas d'accès à la caméra. », et où la rendre|« Prendre le code en photo », « Taper le code »|3|
|Scanner|Produit inconnu|« Produit inconnu d'Open Food Facts. »|« Créer », « Choisir un aliment », « Plus tard »|3|
|Scanner|Sans réseau|« Pas de réseau. Produit noté, valeurs à venir. »|« Ajouter »|3|
|Accueil|Analyse en attente|« 1 repas en attente »|Ouvrir l'entrée|4|
|Entrée|Corriger, sans clé|« Ajoute ta clé pour corriger d'une phrase. »|« Ouvrir Réglages »|4|
|Entrée|Analyse ratée|Message de l'IA, sinon « L'analyse n'a pas abouti. »|« Reprendre », « Saisir à la main », « Supprimer »|4|
|Ajouter|Photo, sans clé|« Ajoute ta clé pour analyser une photo. »|« Ouvrir Réglages »|4|
|Étiquette|Sans clé|« Sans clé Claude, l'étiquette se recopie à la main. »|« Ajouter une clé », ou les champs|10|
|Réglages|Clé refusée|« Clé refusée. »|« Modifier la clé »|4|
|Réglages|Aucune dépense|« Rien encore : chaque réponse de Claude s'ajoutera ici. »|—|10|
|Réglages|Plus de crédit|« Crédit épuisé ou plafond atteint. »|—|4|
|Estimation|Corps incomplet|« Il manque : taille, poids. »|« Utiliser » grisé|5|
|Estimation|« J'allaite », sans l'âge de l'enfant|« Il manque : naissance de l'enfant. »|« Utiliser » grisé|17|
|Accueil|L'enfant allaité a grandi|« L'allaitement change ta cible : la recalculer ? »|« Voir », « Plus tard »|17|
|Estimation|Plus de 24 h|« Ta journée dépasse de 2 h. »|« Utiliser » grisé|5|
|Estimation|Sous le métabolisme de base|« 1 657 kcal, c'est moins que ce que ton corps dépense au repos : 1 718 kcal. »|« Utiliser 1 718 », « Garder 1 657 »|5|
|Analyse, « Corps »|Moins de deux pesées|« La courbe se trace dès deux pesées. », puis « Encore une pesée pour tracer la courbe. »|« Ajouter une pesée », puis « Ajouter une pesée passée »|8|
|Analyse, « Corps »|Masse grasse, moins de deux mesures|« La courbe se trace dès deux mesures. Ta masse grasse se note avec ton poids. », puis « Encore une mesure pour tracer la courbe. »|« Ajouter une pesée », puis « Ajouter une pesée passée »|17|
|Accueil|Poids changé|« Ta dernière pesée change ta cible : la recalculer ? »|« Voir », « Plus tard »|8|
|Décrire|Sans clé ou sans réseau|« Sans clé Claude, l'appli lit la phrase elle-même. »|« Lire la phrase »|10|
|Accueil|Photo en cours|« Claude regarde la photo… », puis « Claude vérifie… »|Ouvrir l'entrée|10|
|Accueil|Score impossible|« Il manque tes cibles. », « 1 repas en attente. »|—|9|
|Ajouter|Liste vide|Comment la remplir : « Aucun favori. Touche ⋯ à côté d'un aliment, puis « Mettre en favori ». »|« Créer une recette », « Créer un aliment »|9|
|Partout|Base disparue|« Tes repas ne sont plus sur cet iPhone. »|« Importer une sauvegarde », « Repartir de zéro »|9|
|Repas|Emballage, sans réseau|« Tel quel pour l'instant. »|« Décomposer », dès que le réseau revient|12|
|Repas|Emballage pas décomposable|« Sa liste d'ingrédients ne suffit pas. »|« Détailler avec Claude »|12|
|Repas|Détailler avec Claude, sans clé|« Ajoute ta clé pour détailler un plat. »|« Ouvrir Réglages »|12|
|Recettes|Première fois, sans réseau|« Les recettes se chargent une fois, avec du réseau. »|« Réessayer », « Créer une recette »|14|
|Recettes|Chargement|« Les recettes arrivent : 12 lettres sur 26. »|—|14|
|Recettes|Rien trouvé|« Rien pour “blanquette”. », « Rien avec ces filtres. »|« Coller un lien », « Enlever les filtres »|15|
|Recette|Étapes, sans clé|« En anglais. Avec ta clé Claude, elles se traduisent. »|« Ouvrir Réglages »|14|
|Recette|Étapes, sans réseau|« En anglais. Avec du réseau, elles se traduisent. »|—|14|
|Recette|Lien, sans clé|« Ajoute ta clé pour lire une page. »|« Ouvrir Réglages », « Créer à la main »|14|
|Recette|Lien, sans réseau|« Pas de réseau. La page se lira à son retour. »|« Créer à la main »|14|
|Mes recettes|Rien encore|« Rien encore. Crée une recette, colle un lien, ou touche l'étoile d'une recette qui te plaît. »|« Ajouter une recette »|14|
|Recettes|Low FODMAP, aucune telle quelle|« Aucune telle quelle. »|La suite de la liste : « En changeant 1 à 3 choses »|15|
|Frigo|Sans clé ou sans réseau|« Sans Claude, compose ta liste. »|« Ajouter un aliment »|16|
|Frigo|Rien reconnu|Le message de Claude, sinon « Rien reconnu sur cette photo. »|« Reprendre une photo », « Ajouter un aliment »|16|
|Frigo|Aucune recette|« Rien de faisable avec ça. »|« Compléter mes placards », « Enlever les filtres »|16|
|Analyse|Pas assez de jours|« Encore 2 jours complets pour voir ton style. »|—|17|
|Analyse|Trop de plats pas détaillés|« 48 % de tes calories viennent de plats pas détaillés. »|« Voir ces repas »|17|

## 7. Journal, entrées et copie

Une entrée est une somme de lignes ; tout le reste s'en déduit. Trois sections rangent le jour, et une jauge dit d'un coup d'œil ce qui est mangé, quand, et ce qui reste.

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
- **J2** Calcule sans arrondi intermédiaire. À l'écran : calories et grammes à l'unité, portions et mesures à deux décimales au plus. Dans un repas ouvert, un aliment sous 10 g garde une décimale, sous 1 g deux, puis « < 0,01 g » : il ne s'écrit jamais zéro.
- **J3** « Ma part » règle ce que j'ai mangé d'une entrée, en parts ou en grammes. En parts : pas de 0,5, saisie de 0,05 à 50. En grammes : le poids de la part, par pas de 10 ; le changer change les parts. Si une ligne se compte à la pièce, sans poids, seules les parts existent. L'écran montre ce qu'il y a dans ma part ; la base garde les lignes pour une portion. Toute quantité tapée, ajoutée ou corrigée par une phrase (I14) est donc celle de ma part, divisée par les portions avant d'être écrite.
- **J4** Une entrée d'une seule ligne n'a pas de portions : « Ma part » règle alors la quantité de la ligne, dans la mesure où elle est notée. Un plat propose « Parts » si sa fiche a une mesure « part », un « paquet » de 500 g au plus ou une pièce ; sinon, des grammes seulement.
- **J5** L'entrée naît au premier aliment ajouté ; les suivants la rejoignent tant que la feuille d'ajout reste ouverte.
- **J6** Une entrée nouvelle prend le jour affiché et l'heure du moment. Sa section s'en déduit : Matin avant 11 h, Midi avant 17 h, Soir ensuite. Dans la base, Matin est `breakfast`, Midi `lunch`, Soir `dinner` ; un ancien goûter, `snack`, s'affiche dans Midi et n'est pas réécrit.
- **J7** Jour, heure et section se modifient. Changer l'heure redéduit la section ; changer la section laisse l'heure. Le jour n'a sa pastille que si ce n'est pas aujourd'hui ; « Changer le jour », dans ⋯, le règle toujours. Un double toucher sur un jour ou une date ouvre le calendrier, sans rien déplacer.
- **J8** Sans nom choisi, l'entrée porte ses trois premières lignes, coupées à leur première virgule : « Oeuf cru, riz blanc, tomate sans précision ».
- **J9** Le journal a toujours trois sections, chacune avec sa couleur, son total, « ⋯ » pour copier (J22) et son +. Les entrées s'y rangent par heure. Une section vide se réduit à son en-tête, sauf celle du moment (J34).
- **J10** Le bandeau montre sept jours et se balaie ; toucher le titre ouvre un calendrier, passé et futur sans limite.
- **J11** Toucher le grand chiffre bascule entre reste et mangé, macros et bandeau compris. Le choix est gardé. Les blocs, eux, ne changent pas.
- **J12** L'éditeur de quantité réunit un champ, les mesures de l'aliment et deux boutons. Pas de 10 en g et ml, de 1 à 20 g et en dessous, de 0,5 sinon ; au plus 5 000 g ou ml, ou 100 mesures. Virgule ou point. Changer de mesure garde le poids.
- **J13** Changer l'aliment d'une ligne garde son poids. Si la nouvelle fiche compte à la pièce, la quantité devient 1.
- **J14** Chaque changement s'écrit aussitôt, sans bouton Enregistrer.
- **J15** Supprimer une entrée (appui long) ou une ligne (balayage) agit tout de suite ; « Annuler », 5 secondes, rétablit à l'identique. Si le repas a changé entre-temps, seules les lignes parties reviennent : un ajout, une part, un nom tiennent. Cela vaut aussi pour « Revenir à l'étiquette » et « Décomposer » (P14).
- **J16** Une copie reprend nom, portions, lignes, quantités, marques, recette et emballages d'origine, et relit les valeurs dans la fiche actuelle. Fiche disparue ou comptée autrement : elle garde celles de la ligne. Copie et original vivent ensuite séparément.
- **J17** « Copier d'hier » recopie les entrées de la veille du jour affiché, aux mêmes heures. Il ajoute sans rien remplacer et annonce « 3 entrées copiées », avec « Annuler ».
- **J18** « Noter à nouveau » copie une entrée à aujourd'hui, à l'heure du moment.
- **J19** Une valeur inconnue s'affiche « ? ». Un total qui en contient s'écrit « au moins », le reste « au plus ». Chaque nutriment compte ses propres inconnues.

### Étape 4

- **J20** Modifier les calories d'une entrée change ses portions : voulues ÷ somme des lignes. À une seule ligne, sa quantité change. Somme nulle ou inconnue : champ bloqué.
- **J21** Toucher une macro affiche la part de chaque ligne, en grammes.

### Étape 6

- **J22** « Copier vers… » part d'une entrée, d'une section ou d'un jour et vise un ou plusieurs jours.

### Étape 8

- **J23** Fibres, sucres et sel ont leur page sur l'accueil et leur carte dans l'entrée, face à un repère d'adulte : 30 g de fibres à atteindre ; 100 g de sucres et 5 g de sel, au plus. Ce ne sont ni des cibles, ni un budget. Le sel garde une décimale.
- **J24** Chaque jour du bandeau de la semaine est entouré d'un anneau : vide et cerné, rien noté ; sauge, de 90 à 110 % du budget ; gris, en dessous ou incomplet, rempli à la mesure du mangé ; hachuré, au-dessus. Un jour à venir n'en a pas : VoiceOver dit seulement s'il est déjà noté.

### Étape 9

- **J25** L'accueil a deux pages, à balayer ou par les points : la jauge et les trois macros ; le score du jour, dans la même jauge en gris, avec fibres, sucres et sel ; toucher le score ouvre son détail (S10). Elles ont la même hauteur : le journal ne bouge pas.
- **J26** Un nutriment est une tuile : son nombre, son nom, son état (« restantes », « mangées », « de trop »), son anneau. L'anneau se remplit à l'ouverture et suit chaque changement ; au-delà de la cible, la part en trop est hachurée.
- **J27** Une entrée est une seule carte, quel que soit le nombre de ses aliments : image, nom, heure, calories, trois macros. L'image est sa photo, sinon celle de sa recette, sinon celle de son emballage, sinon celles de ses deux aliments les plus caloriques (A19). Tant que la bibliothèque se lit, la vignette d'un repas né d'une recette attend son assiette ; ses aliments ne la remplacent que si la recette ou sa photo manque. La toucher ouvre le repas, sur la même image en grand.
- **J28** Sous chaque macro d'une entrée, sa part des calories, comptée à 4, 4 et 9 kcal par gramme. Une macro inconnue : ni pourcentage, ni anneau plein.
- **J30** Le + est sur chaque onglet. Hors de l'accueil, aucun jour ne se voit : il note aujourd'hui.

### Étape 11

- **J31** Le + d'une section ouvre l'ajout sur cette section ; celui de la barre d'onglets, sur la section du moment. Matin, Midi, Soir, en tête de la feuille, la changent sans perdre ce qui est déjà ajouté. L'heure est celle du moment si elle tombe dans la section, sinon 8 h, 12 h 30 ou 19 h 30. Cela vaut pour tout ce qui naît de la feuille : aliment, recette, code-barres, phrase et photo (I4, I5). J7 ne vaut que dans un repas ouvert.
- **J32** La jauge a vingt blocs. Un bloc vaut le vingtième du budget, ou du mangé s'il le dépasse. Matin, midi et soir se suivent, chacun de sa couleur, la limite entre deux arrondie au bloc le plus proche ; ce qui reste est vide. Une section notée a toujours un bloc ; tant qu'il reste une calorie, un bloc au moins est vide ; dès qu'il y en a une de trop, un bloc au moins est hachuré. Sans cible, tout est vide et le chiffre dit le mangé ; une valeur inconnue ne compte pas et le chiffre dit « au plus » (J19). Au centre, ce qui ne tient pas descend, jamais sur les blocs.
- **J33** Quand la jauge quitte l'écran par le haut, un bandeau s'y fixe : « Aujourd'hui, il te reste 920 kcal », les vingt blocs à plat, puis ce qui reste en protéines, glucides et lipides, en grammes, chacun avec son filet. Dépassé : « 120 kcal de trop », « + 75 g ». Un autre jour, son nom remplace « Aujourd'hui, il te reste ». Le toucher remonte en haut.
- **J34** Aujourd'hui, la section du moment, si elle est vide, dit « Rien noté » et propose « Ajouter » et « Recettes sous 920 kcal » (R22), au reste du jour, côte à côte si les mots tiennent, et ensemble dès l'ouverture ; sans cible ou sans reste, « Recettes ». Un jour entièrement vide propose aussi « Copier d'hier », au-dessus des sections, si la veille a une entrée.

### Étape 12

Ajouter un plat, c'est ajouter ses aliments : leur poids fait le total, et chacun se change. Quand ce n'est pas possible, le plat reste une ligne. Dans le journal, une seule carte dans les deux cas. C'est A17 et A20.

- **J35** Dans un repas ouvert, chaque aliment a son image, ses calories, son poids à l'unité et deux boutons, − et +, au pas de J12 ; compté en mesures, il les dit à côté de ses calories. Son nom court garde son état et ce qui en ferait un autre aliment, « Tomate, concentré », « Oeuf, blanc cru » ; le reste suit ses calories. − s'arrête au dernier pas : pour retirer, on balaie. Toucher la quantité ouvre l'éditeur, prête à être tapée ; toucher le nom l'ouvre aussi, « OK » du clavier le referme. Toucher l'image ouvre le menu de l'aliment ; ouverte, la rangée montre ce menu à la place de − et +. « Ajouter un aliment » est en tête de la liste : une ligne seule à laquelle on en ajoute une autre devient un groupe, avec son nom (J8) et son total.
- **J36** Un repas se lit « Dans ma part, 300 g » ou « Pour 100 g ». Dans ma part, changer un aliment change le poids de la part. Pour 100 g, la part ne bouge pas : l'aliment changé garde la valeur tapée, au plus 100 g, et les autres se partagent le reste dans leurs proportions. Quantités et calories de chaque aliment se lisent alors pour 100 g ; le total et les macros restent ceux de ma part. Un aliment sans poids masque « Pour 100 g » ; une ligne seule n'a pas ce choix.
- **J37** L'entrée d'une recette pesée cuite (R3) retient ce que la cuisson a fait perdre à une portion, `loss_g` : « Ma part » et « Pour 100 g » le retirent de la somme des lignes. Une ligne ajoutée, retirée ou changée change donc la part d'autant, et deux plats dans un repas additionnent leurs pertes, dans n'importe quel ordre. Quand les lignes ne pèsent plus assez, la part est leur somme.

Exemples à tester :

|Règle|Départ|Résultat|
|---|---|---|
|J2|2 œufs, 150 g de riz cuit, 1 tomate|395,54, affiché 396 kcal ; P 18, G 54, L 11|
|J3|2 œufs, 150 g de riz, 1 tomate ; 2 parts|791 kcal ; l'écran montre 4 œufs, 300 g de riz, 2 tomates|
|J16|40 g d'une barre à 400 kcal, fiche corrigée à 450|Original 160, copie 180|
|J17|Hier 555,54 ; copie, riz passé à 200 g|Aujourd'hui 633, hier 556|
|J19|Budget 2 451 ; mangé 555,54 et une ligne « ? »|« au moins 556 », « au plus 1 895 »|
|J20|Entrée de 395,54, 600 voulues|Portions 1,5169, affichées 1,52|
|J20|100 g de riz cuit, 200 voulues|129 g|
|J6|Une pomme notée à 16 h 10|Midi|
|J31|+ de Matin, à 14 h 32|Matin, 8 h|
|J32|Budget 1 961 ; 314 le matin, 727 à midi|3 blocs beurre, 8 ciel, 9 vides ; « 920 »|
|J32|Le même, et 343 le soir|3, 8, 3 lavande, 6 vides ; « 577 »|
|J32|Le même, et 1 040 le soir|3, 7, 9 et 1 hachuré ; « 120 kcal de trop »|
|J32|20 kcal le matin|1 bloc beurre, 19 vides|
|J33|211 g de glucides mangés sur 136|« + 75 g » ; filet sauge à 64 %, le reste hachuré|
|J36|Moussaka, 300 g ; dans ma part, bœuf de 72 à 102 g|Part de 330 g, 415 kcal|
|J36|La même ; pour 100 g, bœuf de 24 à 34 g|Part de 300 g : bœuf 102 g, aubergine 63 g, 392 kcal|

## 8. Aliments et recherche

La table Ciqual donne les aliments courants, embarqués et cherchables sans réseau ; l'utilisateur crée le reste. Une photo donne envie et se reconnaît plus vite qu'un nom. Elle ne bloque jamais rien : sans elle, le dessin de la V1.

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
- **A7** À la première ouverture et à chaque nouvelle version, recopie `ciqual.sqlite` dans `food` et `food_unit`, en gardant identifiants, corrections, favoris et mesures de l'utilisateur. Pendant la recopie, la table d'avant sert ; une fois finie, l'écran ouvert se relit et la bibliothèque se recalcule, une fois.
- **A8** Une seule recherche d'aliments, pour la frappe et pour l'IA : `recherche.mjs` porté en TypeScript, ordre de tri inchangé, libellés découpés une fois au chargement.
- **A9** Elle part à deux lettres, à chaque frappe, sur Ciqual, les aliments personnels et les produits déjà utilisés. Vingt aliments au plus, puis vingt produits (P12).
- **A10** « Déjà utilisés » passe avant : trois au plus parmi les réponses, le plus récent d'abord. Champ vide : les vingt derniers, sous « Récents » (A14). Une entrée née d'une recette, d'un emballage décomposé ou de Claude y compte pour un seul plat, une fois, à sa dernière note : son image, ses calories, le nombre de ses aliments et « Hier midi », « Mardi soir » ou « 3 décembre » ; son + la note à nouveau, dans la section choisie, ou verse ses aliments dans l'entrée en cours. Ses aliments n'y entrent pas un à un et ne changent pas la dernière quantité d'A11. Versée dans un repas commencé par des aliments, une recette y laisse ses aliments un à un : rien ne les distingue.
- **A11** Un résultat montre son image (A19), son nom court, son état en étiquette (« cru », « cuit »), la suite du nom, puis les calories de ce qu'ajoute son + et cette quantité : la dernière notée, sinon la première mesure, sinon 100 g, 100 ml ou 1 pièce ; en dessous, la marque ou les calories pour 100 g, « Table Ciqual » si le + ajoute justement 100 g. Le contenu entier d'un paquet se choisit, il ne se propose pas. « (aliment moyen) » et « sans précision » ne s'affichent pas ; VoiceOver dit le nom entier. Toucher la ligne ajoute et ouvre l'entrée.
- **A12** « Créer » ferme toujours la liste. Seul le nom est obligatoire ; un champ vide est inconnu. Valeurs pour 100 g, 100 ml ou 1 pièce, mesure facultative. Bornes : 902 kcal et 100 g par macro pour 100 ; 5 000 kcal et 500 g à la pièce ; hors d'elles, la valeur reste affichée et « Enregistrer » est grisé. L'aliment créé se modifie et se supprime.
- **A13** Une fiche pour 100 ml se compte en ml. Entre g et ml, 1 ml vaut 1 g, et l'éditeur l'écrit.

### Étape 9

- **A14** Champ vide, quatre listes : Récents, Favoris, Recettes, Mes aliments. Vide, chacune dit comment la remplir.
- **A15** Chaque aliment a un dessin, tiré de son nom par une table de mots. Le premier mot reconnu l'emporte, deux mots qui se suivent passent avant un seul, et la préparation ne compte pas (« cuit à l'eau », « au sirop », « sans sucres ajoutés »). Aucun mot reconnu : une assiette.

Exemples de A15 : « Pâté de campagne » 🥓, « Pâte à tartiner chocolat et noisette » 🍫, « Fenouil, bouilli/cuit à l'eau » 🥬, « Pain au chocolat » 🥐, « Haricot vert » 🫛, « Haricot rouge » 🫘.

### Étape 10

- **A16** Sans Claude, « Décrire » lit la phrase sur l'iPhone, sans réseau, tapée ou dictée, ponctuée ou non. L'entrée est à part, marquée « ≈ », et s'ouvre pour relire.
  - **Découper** Un aliment commence à chaque quantité, virgule, « et », « avec », « plus », « puis », ou article « du », « des », « de la ». Un nom que la base porte en entier ne se coupe pas. « Non » et « je veux dire » remplacent l'aliment d'avant ; « pas de dessert » ne note rien ; « le matin » et « au restaurant » ne sont pas des aliments.
  - **Reconnaître** Chaque aliment vient de la recherche (A8) si la correspondance est sûre : tous les mots, à une faute de frappe près. Quelques noms courants et marques ont leur équivalent dans une table. Sinon la ligne reste à compléter, « ? », jamais un voisin (I11).
  - **Peser** Nombres en chiffres ou en lettres, fractions, « 1 kg 200 », « 2 fois 100 g ». La mesure de la fiche passe d'abord, puis des poids usuels, signalés comme supposés : cuillère à soupe 15 g, verre 200, bol 250, tranche 30, assiette ou plat composé 300 ; œuf 50 g, noisette 1 g, pomme 150 g et plus de cent autres pièces. Un compte sans poids connu ne se multiplie pas. Une quantité tue prend la mesure habituelle ; une matière grasse, une sauce ou un sucre, 10 à 15 g.
  - **Détailler** Un plat dont mes recettes ou la bibliothèque ont la composition, sous ce nom entier, entre avec ses aliments (A17) : une part, ou le poids et les parts dits ; une assiette vaut une part, un bol ou de petites pièces disent un poids. Mes recettes passent d'abord ; la version low FODMAP, si « strict » est allumé. Seul, il donne son nom et sa photo à l'entrée ; avec autre chose, elle s'appelle « Moussaka, pomme ». Sinon il reste une ligne.

|Phrase de A16|Lignes|
|---|---|
|« 2 œufs, 150 g de riz et une tomate »|2 œufs ; 150 g de riz ; 1 tomate|
|« j'ai mangé deux œufs cent cinquante grammes de riz blanc et un verre de lait »|2 œufs ; 150 g de riz blanc ; 200 ml de lait|
|« dix noisettes »|10 g, 63 kcal|
|« deux pommes non trois »|3 pommes|

### Étape 12

|Façon d'ajouter|Ses aliments viennent de|Sinon, tel quel|
|---|---|---|
|Recherche|Mes recettes, puis la bibliothèque (R8), puis « Détailler avec Claude » (I4)|La fiche Ciqual ou le produit|
|Phrase, photo|Claude (I4, I5), ou l'appli sans lui (A16)|Une ligne « ? » à compléter (I11)|
|Code-barres|La liste d'ingrédients d'Open Food Facts, calée sur l'étiquette (P13)|Le produit|

- **A17** Un plat s'ajoute aliment par aliment dès que l'appli connaît sa composition : cherché, pris dans une liste, décrit, photographié ou scanné. L'entrée porte son nom et sa photo ; ses aliments, en grammes servis, sont ses lignes, et leur somme fait son total (J1). Rien ne force ce total. Sans composition connue, le plat reste une ligne (A20) : l'appli n'en invente aucune.
- **A18** Chercher un plat donne deux groupes. « Aliment par aliment » : mes recettes puis la bibliothèque, par leur titre et si tous les mots y sont, quatre au plus, avec les calories d'une part, son poids, ses quatre aliments les plus lourds en petit et leur nombre ; puis « Détailler avec Claude ». Toucher la carte ouvre sa fiche ; son + l'ajoute sans quitter la feuille. « Aliments et produits » : comme en V1 ; un plat emballé choisi là se décompose comme s'il était scanné (P13). Le premier groupe passe devant quand le meilleur aliment trouvé est un plat composé (groupe Ciqual 01) ou qu'aucun ne répond ; derrière, sinon. Sans recette, il n'en reste que « Détailler avec Claude », à la place que dit I4. Avec « Low FODMAP strict » (R20), la bibliothèque n'y propose que ce qui est admis, ou sa version adaptée ; mes recettes y restent toutes.
- **A20** Un plat noté tel quel est une ligne : « Parts » ou « Grammes », et ce que vaut une part, « 1 part = 300 g, 133 kcal pour 100 g ». Sans mesure, « 133 kcal pour 100 g » seulement. Il propose « Détailler avec Claude », qui ouvre Corriger (I14), la phrase déjà écrite, et le remplace par ses aliments après accord ; le repas garde son nom, et un emballage sa photo et son étiquette. Un aliment simple, un œuf, une pomme, n'a ni l'un ni l'autre.

|Règle|Départ|Résultat|
|---|---|---|
|A18|« moussaka »|Les recettes d'abord : la meilleure fiche est un plat composé|
|A18|« riz »|Les aliments d'abord|

### Étape 13

- **A19** L'image d'un aliment, dans l'ordre : la photo de son emballage ; la photo détourée du même ingrédient chez TheMealDB, par une table de mots comme celle des dessins (A15), sinon par la table des ingrédients ; le dessin, sur un pastel. Le début du nom compte seul : une tarte aux pommes n'est pas une pomme, une pizza au jambon n'est pas du jambon. Un même aliment a la même image partout ; seuls une cinquantaine d'aliments rares, que la table seule connaît, gardent leur dessin dans la vignette d'un repas, et partout tant que la bibliothèque n'est pas lue. Elle se charge à l'affichage, avec un écran d'avance, prend sa place sans décaler l'écran, et reste sur l'iPhone (D15). Absente, abîmée ou sans réseau : le dessin, sans message ; elle se redemande au retour du réseau, ou dix minutes plus tard.

```
Emballage   https://images.openfoodfacts.org/images/products/330/274/004/4786/front_fr.1123.200.jpg    11 Ko, CC BY-SA
            code sur 13 chiffres, coupé 3/3/3/4 ; la fin vient du pack ou de image_front_small_url
Aliment     https://www.themealdb.com/images/ingredients/Salmon-small.png    200 × 200, fond transparent, 27 Ko ; espace : « _ »
Plat        https://www.themealdb.com/images/media/meals/{…}.jpg/small, 10 Ko, dans une liste ; /medium, 38 Ko, sur sa fiche
Les trois répondent « Access-Control-Allow-Origin: * » : fetch, puis Blob dans IndexedDB.
```

Mesuré : 150 produits du pack tirés au hasard ont tous une photo de face. Environ 180 ingrédients détourés couvrent 40 % de Ciqual ; le dessin, 80 %.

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
q suit la syntaxe Lucene : remplace : " ( ) [ ] { } * ? ~ ^ \ / + - ! & | par une espace, puis ajoute countries:"en:france" (countries_tags rend HTTP 400).

Export de l'étape 7 : https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz
0,9 Go compressé, colonnes séparées par des tabulations, un produit par ligne. Cellule vide : valeur inconnue.
Garde : countries_tags contient en:france ; nom, energy-kcal_100g, proteins_100g, carbohydrates_100g et fat_100g présents.
Trie par unique_scans_n décroissant.
```

|Besoin|Champ|Piège|
|---|---|---|
|Nom|`product_name_fr`, sinon `product_name`|Vide : « Produit » et le code. Tout en capitales, il se lit en minuscules : « Moussaka au bœuf »|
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
- **P3** Cherche dans l'ordre : aliment personnel portant ce code, produit déjà dans `food`, pack hors ligne (P11), Open Food Facts. La lecture en ligne demande en plus `ingredients`, `categories_tags`, `food_groups_tags` et `image_front_small_url`. Un produit lu reste dans `food`, sans expiration. Sans calories ni macros, il compte comme inconnu. Un produit gardé de la V1, dont `parts_at` est vide, se complète une fois, derrière, pour ses ingrédients, sa photo et sa famille : dans le pack, puis en ligne si c'est un plat préparé ou s'il lui manque sa photo, cinq lectures par minute au plus ; le reste va au scanner et aux codes en attente. Inconnu, il ne se redemande plus. Ni ses valeurs ni un repas noté ne changent.
- **P4** La portion de l'emballage devient une mesure, « part (30 g) » ; le contenu entier, une autre, « paquet (500 g) ». Une quantité s'y lit comme celle d'une recette : « 1 part, 30 g », « 2 parts, 60 g ».
- **P5** Passe chaque fiche, personnelle comprise, à `controler` de `controles.py`. Une anomalie pose le badge « valeurs douteuses » et son motif, sans bloquer. Kilojoules pris pour des calories : propose la valeur ÷ 4,184.
- **P6** Corriger une fiche Ciqual ou produit écrit dans `food_correction`, s'annule et survit aux mises à jour. Depuis une entrée, la correction change cette ligne, pas les autres.
- **P7** Produit inconnu : propose de le créer d'après l'emballage, code gardé, de choisir un aliment proche ou de remettre à plus tard.
- **P8** Sans réseau, ou remis à plus tard, ajoute la ligne : code, 100 g par défaut, valeurs « ? ». Au lancement et au retour du réseau, cherche les codes en attente et remplis toutes les lignes vides du même code, copies comprises. Une ligne remplie ne bouge plus, sauf un plat préparé, qui suit P13 au poids noté.
- **P9** « Produits en ligne », sous les résultats, cherche par nom et marque : un appel par appui, jamais à la frappe. Le produit choisi se lit ensuite par son code.

### Étape 7

- **P10** `scripts/build-pack.ts` lit l'export CSV en flux et écrit `public/produits_fr.sqlite`, 15 Mo au plus : 50 000 produits au plus, sans anomalie (P5). Trois colonnes de plus : `image`, la fin de `image_small_url`, ce qui dit la langue et la version de la photo ; `dish`, 1 si `categories_tags` contient `en:meals` ; `family` (S17). L'export international préfère le nom anglais, un produit sur dix ; l'export `fr.openfoodfacts.org.products.csv.gz` garde les noms français.
- **P11** Le pack se télécharge en arrière-plan après la première ouverture, puis passe avant le réseau dans P3. Un produit utilisé se recopie dans `food` ; le pack reste un fichier à part.
- **P12** La recherche par nom interroge aussi le pack, sans réseau : présélection FTS5 sur les racines, puis tri A8.

### Étape 12

- **P13** Un emballage rangé dans `en:meals` (plats préparés) se décompose si `v2/reference/decomposer.mjs` rend une liste : 90 % de son poids en aliments connus, et l'étiquette retrouvée à 10 % près pour les calories, à 2,5 g près pour chaque macro. Le résultat reste dans `food_part` : le même plat se rescanne sans réseau. Trouvé dans le pack ou sans réseau, il s'ajoute tel quel : « Tel quel pour l'instant. » Sa liste se lit alors derrière, au retour du réseau ou au lancement ; ses aliments le remplacent sans rien dire si le repas est d'aujourd'hui et que personne ne l'a touché, ni sa quantité, ni son nom ; sinon, par « Décomposer ». Le calage prend les valeurs de la fiche, corrections comprises (P6), une fois : la corriger ensuite ne refait pas ses parts.
- **P14** Une ligne née d'un emballage le retient (`from_food_id`). Le repas montre alors l'étiquette sous ses calories : « Étiquette : 384 kcal pour 300 g ». « Revenir à l'étiquette », dans « ⋯ », remplace ces lignes, et elles seules, par le produit en une ligne, au poids qu'elles font ; « Décomposer », là et sous le plat, fait l'inverse. Avec deux emballages dans un repas, chaque étiquette et chaque action nomme le sien. La part est la portion de l'emballage, sinon son contenu entier jusqu'à 500 g, sinon 300 g ; un plat préparé la propose toujours, jamais la dernière quantité notée (A11).

P13, mesuré le 25 décembre 2026 sur les 150 plats préparés les plus scannés en France : 68 se décomposent, à 2 % près au milieu, en 5 ms chacun. Le reste se note tel quel, surtout faute d'ingrédients reconnus.

|Règle|Départ|Résultat|
|---|---|---|
|P13|Moussaka Fleury Michon, 128 kcal pour 100 g|12 aliments : bœuf 21,3 %, aubergine 21,2 %, tomate 14,1 %…|
|P13|Lasagnes à la bolognaise Fleury Michon|Tel quel : 399 kcal pour 300 g|

## 10. Photo, texte et étiquette

L'IA dit ce qu'il y a et combien ; la base dit ce que ça vaut. Compte un quart à un tiers d'écart par repas : l'écran aide à corriger les poids.

```
POST https://api.anthropic.com/v1/messages      avec fetch, depuis la page
x-api-key: {clé}    anthropic-version: 2026-10-21    content-type: application/json
anthropic-dangerous-direct-browser-access: true      autorise l'appel direct depuis un navigateur
{
  "model": "claude-sonnet-5-6",
  "max_tokens": 8000,                                 4 000 pour une phrase, un choix ou une étiquette
  "system": {consignes},
  "output_config": { "effort": "medium", "format": { "type": "json_schema", "schema": {schéma} } },
  "messages": [{ "role": "user", "content": [
    { "type": "image", "source": { "type": "base64", "media_type": "image/jpeg", "data": "…" } },
    { "type": "text", "text": "…" }
  ] }]
}
N'envoie pas temperature : elle est refusée. Sans texte, n'envoie pas de bloc text vide.
"effort" : "medium" pour une photo et sa vérification, "low" sinon. Délai : 120 s pour une photo, 60 s sinon.
Réponse : contrôle stop_reason, puis lis le dernier bloc text ; un bloc de raisonnement peut le précéder.
```

|Usage|Modèle|Consignes et schéma, dans `reference/ia/`|Coût estimé|
|---|---|---|---|
|Photo|`claude-sonnet-5-6`|`consignes-analyse.txt`, `schema-analyse.json`|0,02 $|
|Vérification de la photo|`claude-sonnet-5-6`|`src/ai/check.ts`, même schéma|0,02 $|
|Phrase, recette, correction|`claude-haiku-5-5`|Les mêmes|0,001 $|
|Choix dans la base|`claude-haiku-5-5`|`consignes-choix.txt`, `schema-choix.json`|0,0003 $|
|Étiquette|`claude-sonnet-5-6`|`consignes-etiquette.txt`, `schema-etiquette.json`|0,02 $|

### Étape 4

- **I1** La clé se tape dans Réglages, se vérifie par un appel court et reste dans le `localStorage` de l'appli installée, nulle part ailleurs : ni base, ni export, ni code, ni dépôt. L'écran conseille de fixer un plafond de dépense : il se règle pour un espace de travail, pas par clé.
- **I2** Tout appel passe par `src/ai/`, deux modèles réglables, « Photo, frigo et étiquette » (Opus 5.6, Sonnet 5.6 ou Haiku 5.5) et « Texte, traduction et lien ». N'envoie que l'image et la note, ou le texte utile. Redessine l'image dans un canvas, grand côté de 1 344 pixels, JPEG à 0,8 : la position GPS disparaît.
- **I3** Envoie consignes et schémas tels quels. Contrôle la réponse avec `zod` et refuse toute clé absente du schéma, calories comprises. Un nom d'aliment, un terme ou une proposition qui cite des calories perd cette mention ; un nom d'entrée ou un message disparaît.
- **I4** « Détailler avec Claude », sous les résultats dès trois lettres et en tête dès deux mots, crée aussitôt une entrée à part, au nom du texte, en attente, puis la remplit. La tuile « Décrire » ouvre un champ pour une phrase entière, avec la même suite. Sans clé, sans réseau ou l'option d'I17 éteinte, « Lire la phrase » remplace les deux (A16).
- **I5** « Photo du plat », ou « Photo » sous un texte tapé, ouvre l'appareil photo d'iOS (`<input type="file" accept="image/*" capture="environment">`) ; « Photothèque », le même champ sans `capture`. L'image choisie crée son entrée à l'heure du moment, portions à 1, et l'écran revient au journal. Un texte déjà tapé dans le champ de recherche part comme note. Une photo passe toujours par Claude : sans clé, l'appli le dit et mène à Réglages.
- **I6** Rapproche chaque ligne de la base : choix mémorisé (I10), puis produit déjà utilisé si une marque est donnée, puis recherche A8 sur `nom`, `termes` et `alternatives`, huit candidats, même état d'abord. « frit » compte comme cuit ; « sec », « liquide » et « inconnu » n'excluent rien. Sans IA, retiens un candidat de même état dont la clé de tri vaut `palier` 0 et `couverture` 1.
- **I7** Les lignes restantes partent en un seul appel : nom, état, marque, candidats numérotés sans calories. Un numéro hors liste vaut 0. Appel échoué : prends le premier candidat. Pour une photo, cet appel part en dernier, une fois la vérification faite, échouée ou coupée dans les options.
- **I8** Une quantité donnée par l'utilisateur (`donnee`), dans une mesure connue de l'aliment, se convertit par la base. Sinon, garde l'unité et le poids de l'IA : `unit_amount` = grammes ÷ quantité. Hors de 1 à 2 000 g, fais confirmer.
- **I9** L'entrée compte tout de suite, marquée « ≈ » jusqu'à « C'est bon » ou la première modification. Mets en avant ses deux lignes les plus caloriques ; signale les lignes supposées.
- **I10** Quand l'utilisateur remplace l'aliment choisi par l'IA, propose d'abord les `alternatives` et mémorise son choix dans `food_match`.
- **I11** Une ligne sans aliment garde nom et poids, valeurs « ? », et propose chercher, scanner, créer.
- **I12** Une entrée sans ligne est en attente. L'analyse part au retour du réseau ou à l'ouverture, une à la fois, selon les états de `analysis` et le tableau d'erreurs. Une ligne saisie à la main annule l'attente. Une photo en attente dit « Claude regarde la photo… », puis « Claude vérifie… » ; une phrase ou une correction, « Analyse en cours » ; sans réseau, « En attente du réseau ». Sans réseau du tout, une phrase n'attend pas : l'iPhone la lit (A16).
- **I13** Garde la réponse brute, le modèle et la version du contrat. Une analyse réussie ne se relance jamais seule. Une réponse déjà rangée ne se redemande pas : « Reprendre » après « Saisir à la main » repart d'elle. Pour une photo relue, la réponse gardée est la seconde.
- **I14** « Corriger », sur une entrée passée par l'IA, envoie les lignes numérotées (nom, quantité, unité, grammes) et la phrase. Montre les différences avant d'appliquer : gardée, changée, ajoutée, retirée. Celles qui touchent une ligne d'origine `user` sont décochées, sauf le plat que « Détailler avec Claude » remplace (A20) : gardé, il compterait deux fois.
- **I15** Le mode Étiquette lit le tableau nutritionnel, le contrôle (P5), l'affiche pour accord, puis crée ou corrige la fiche. Sans clé ou sans réseau, il ouvre la saisie à la main et dit pourquoi.
- **I16** Une entrée en attente ne se copie pas ; le message le dit : « 2 entrées copiées, 1 en attente laissée ».

### Étape 10

- **I17** « Améliorer avec Claude », dans « Décrire », et « Améliorer la dictée avec Claude », dans Réglages, sont le même réglage, allumé par défaut. Éteint, sans clé ou sans réseau, la phrase se lit sur l'iPhone (A16) et rien ne part ; sans clé ou sans réseau, l'interrupteur est grisé et dit pourquoi, le choix gardé ne change pas.
- **I18** Chaque photo est lue deux fois. Claude donne le nom du plat, les aliments et leurs poids ; l'appli les rapproche de la base ; puis Claude revoit l'image avec la note, la liste numérotée et l'aliment retenu, « (à confirmer) » s'il n'est pas sûr, et rend la liste corrigée, dans le même schéma, donc sans calories. Une ligne gardée garde son aliment ; les autres se cherchent de nouveau. L'entrée se remplit une fois, à la fin, sous le nom du plat, chaque aliment sur sa ligne ; l'appli seule calcule. Elle réunit le même aliment noté deux fois et retire une ligne sans quantité ni poids. « Vérifié par Claude » se lit sous les calories jusqu'à « C'est bon ». Si la seconde lecture échoue, refuse, tarde ou ne voit rien, la première sert ; appli fermée entre les deux, seule la seconde repart. « Vérifier chaque photo » se coupe dans Réglages : deux lectures coûtent deux fois plus.
- **I19** Chaque réponse de Claude compte ses jetons, relances et vérification de la clé comprises ; l'appli en garde le jour, l'usage, le modèle, les jetons et le prix au tarif du jour dans `ai_call`, sans attendre ni bloquer l'analyse. Ni la clé, ni le texte, ni la photo n'y sont, et un tarif qui change ne réécrit pas le passé. Réglages montre « Dépense Claude », sous la clé, sur 7, 30 ou 90 jours : le total, le nombre d'appels, une barre par jour ; toucher une barre ouvre dessous son prix et ses appels par usage. Moins d'un centime s'affiche « < 0,01 $ ». Un modèle au tarif inconnu donne « ? », et le total « au moins ». La facture d'Anthropic fait foi. Sans clé ni dépense, pas de carte.

|Modèle, tarif du 25 décembre 2026|Entrée, par million de jetons|Sortie|
|---|---|---|
|Opus 5.6|4 $|20 $|
|Sonnet 5.6|2 $|10 $|
|Haiku 5.5|0,10 $|0,50 $|

|Erreur (I12)|Suite|
|---|---|
|Pas de réseau|Attente, sans compter d'essai|
|Appli fermée pendant l'envoi|Au lancement, `running` depuis plus de 2 min redevient `waiting` ; une photo déjà lue repart aussitôt à la vérification|
|Clé absente|Ouvre la clé dans Réglages, n'attend pas|
|401|« Clé refusée », pas de relance|
|402, ou 429 sans `retry-after`|« Crédit épuisé ou plafond atteint », pas de relance|
|429, 500, 529, délai dépassé|Deux relances selon `retry-after`, sinon à 5 puis 20 s ; ensuite, attente. La vérification d'une photo se relance une fois au plus, et jamais après un délai dépassé : la première lecture sert|
|`stop_reason` `max_tokens`|Une relance, avec deux fois plus de place|
|`stop_reason` `schema_enforcement_failed`|Une relance, puis échec|
|`stop_reason` `refusal`, 400, réponse refusée par I3|Échec, pas de relance|
|`statut` `aucun_aliment` ou `illisible`|Échec : la carte reste, avec le message de l'IA et ses trois actions|

Exemple : « 2 œufs » donne 100 g et 140 kcal par la base, même si l'IA annonce 110 g.

### Étape 14

Trois usages de plus, avec les mêmes règles : la clé reste sur l'iPhone, une réponse hors du schéma est refusée, Claude ne donne jamais de calories.

- **I21** Traduction : les étapes d'une recette, avec `consignes-traduction.txt` et `schema-traduction.json`. Une réponse vide ou refusée laisse l'anglais.
- **I22** Lien : l'adresse, dans le message de l'utilisateur, avec `consignes-lien.txt`, `schema-lien.json` et l'outil `web_fetch_20250910`, `max_uses` à 1, `max_content_tokens` à 30 000. La réponse est le dernier bloc `text`. Une adresse de plus de 250 caractères perd ce qui suit « ? » ; une page que l'outil ne lit pas donne `pas_de_recette`.

|Erreur de `web_fetch`(I22)|Texte|
|---|---|
|`url_not_allowed`|« Ce site ne se laisse pas lire. »|
|`url_not_accessible`, `unavailable`, `too_many_requests`|« La page ne répond pas. », et « Réessayer »|
|`statut` `pas_de_recette`|Le message de Claude, sinon « Pas de recette sur cette page. »|

### Étape 16

- **I20** Frigo : les photos, numérotées, avec `consignes-frigo.txt` et `schema-frigo.json`. Les cadres sont en pixels de l'image envoyée : à cette taille, Claude ne la réduit pas. L'appli borne un cadre à l'image et ignore un cadre vide ou retourné ; l'aliment reste dans la liste.

|Usage|Modèle|`effort`, `max_tokens`|Coût estimé|
|---|---|---|---|
|Frigo|`claude-sonnet-5-6`|`medium`, 8 000|0,03 $ par photo|
|Traduction|`claude-haiku-5-5`|`low`, 4 000|0,0005 $|
|Lien|`claude-haiku-5-5`|`low`, 4 000|0,005 $|

Contrats dans [v2/reference/ia/](v2/reference/ia/), à recopier comme ceux de la V1 (`npm run schema`). L'enveloppe de l'appel, les erreurs et les relances sont celles de la tête de cette partie ; « Dépense Claude » (I19) compte ces usages sous « Frigo », « Traduction » et « Lien ». L'écran de la clé dit ce qui part en plus : une photo du frigo, une adresse de recette.

## 11. Cibles, setups et estimation

Une cible, c'est quatre nombres liés entre eux, saisis ou calculés, et chaque jour garde la sienne.

```
cible(j)    = dernière ligne de target_period avec from_day ≤ j ; avant la première, la première
report(j)   = 0 si éteint, ou si hier est vide, en attente ou incomplet ;                         étape 8
              sinon reste(hier), entre 0 et le plafond
budget(j)   = cible(j) + report(j)
glucides(j) = arrondi(max(0 ; budget(j) − 4 P − 9 L) ÷ 4)
```

### Étape 1

- **C1** 4 × protéines + 9 × lipides + 4 × glucides = calories, à 2 kcal près. Changer calories, protéines ou lipides recalcule les glucides ; changer les glucides recalcule les calories.
- **C2** Protéines et lipides au-dessus des calories : enregistrement bloqué, excès affiché en kcal et en grammes, arrondi au-dessus.
- **C3** Nombres entiers : 800 à 10 000 kcal, 0 à 1 000 g par macro. Hors de ces bornes, la phrase le dit et « Enregistrer » est grisé ; rien n'est ramené en silence.
- **C4** Enregistrer écrit le setup « Mes cibles » et la ligne d'aujourd'hui de `target_period`, jamais une ligne passée, même si minuit passe écran ouvert. Ouvert depuis un jour passé, l'écran dit qu'il vaut dès aujourd'hui.
- **C5** Protéines et lipides du jour restent ceux de la cible ; les glucides prennent la différence.
- **C6** Une ligne d'aide explique pourquoi macros et calories peuvent différer : les calories mangées viennent de la base, fibres et alcool compris.

### Étape 5

- **C7** Les setups se cherchent sans accents ni casse, se créent, se dupliquent, se renomment et se suppriment, sauf l'actif. Nom unique.
- **C8** Activer un setup ou modifier l'actif vaut dès aujourd'hui. Aucun jour passé ne change, même si le setup est supprimé.
- **C9** « Estimer mes calories », sur Cibles, ouvre l'estimation, facultative et sans réseau. Choisir l'un des six objectifs de `golden.json`, sous la liste des setups, l'ouvre aussi, objectif réglé, et crée un setup à son nom.
- **C10** Un seul corps pour tous les setups : sexe, allaitement (C25), date de naissance, taille, masse grasse facultative, formule. Le poids tapé dans l'estimation devient la pesée du jour ; un poids repris de la dernière pesée ne se pèse pas une seconde fois. La masse grasse proposée est la dernière mesurée (S25) ; tapée ici, elle vaut jusqu'à la mesure suivante, sans devenir une pesée. Bornes : 30 à 300 kg, 120 à 230 cm, 15 à 100 ans, 3 à 60 %. Katch-McArdle ne demande que le poids et la masse grasse.
- **C11** Une seule semaine type, préremplie par `journeeParDefaut`, heures par quart. Les loisirs sont le reste jusqu'à 24 h, non modifiable. Les MET se modifient sous « Avancé ».
- **C12** Les sports se cherchent parmi les 61 activités : heures par semaine et, pour la course, allure de 2:30 à 15:00 par km. Garde identifiant, heures et allure, pas le MET.
- **C13** Porte `moteur-corrige.mjs` en TypeScript. Les dix cas de `golden.json` rendent `corrige` : entiers identiques, autres valeurs à 0,000001 près. La cible contient toujours le sport de la semaine type ; la colonne `sport_mode` ne sert plus.
- **C14** Protéines de 1,4 à 3,2 g/kg, par 0,1 ; lipides de 0,8 à 1,8, par 0,05. L'objectif les règle ; une valeur réglée à la main reste, et « Valeurs conseillées » la remet.
- **C15** Le résultat suit chaque saisie : calories, macros, pourcentages à somme de 100, cible actuelle en regard.
- **C16** Une journée de plus de 24 h bloque « Utiliser » et « Ajuster » ; le cas C2 ne bloque que « Utiliser ». Au premier lancement, si les grammes conseillés dépassent les calories, le plan baisse les protéines par 0,1 g/kg, puis les lipides par 0,05, dans les bornes de C14, et le dit.
- **C17** Cible sous le métabolisme de base : explique-le sans juger et propose ce métabolisme, arrondi au-dessus ; garder la valeur calculée reste possible. Une cible tapée à la main affiche la même phrase, sans bloquer.
- **C18** « Utiliser » copie les quatre nombres dans le setup, garde la trace du calcul (`estimate`) et l'active. « Ajuster » ouvre Cibles avec ces nombres. « Fermer » ne change rien et garde la saisie ; une pesée enregistrée ensuite en fait oublier le poids.
- **C19** « Voir le calcul » déroule chaque étape avec ses nombres, NAP à trois décimales, et la marge courante de 12 %.

### Étape 8

- **C21** Report : option de Réglages, éteinte par défaut, plafond de 200 kcal, réglable de 50 à 500.
- **C22** Si la dernière pesée déplace d'au moins 50 kcal la cible d'un setup estimé, l'accueil propose de la recalculer, sans rien changer seul. L'âge d'un enfant allaité compte aussi (C25). En Katch-McArdle, une masse grasse mesurée un autre jour que l'estimation compte aussi ; tapée, non. « Voir » et « Refaire l'estimation » partent du setup actif et de la dernière pesée, sans la saisie laissée par « Fermer ».

### Étape 9

- **C23** Au premier lancement, sans repas ni cible, sept questions, une par écran : sexe, date de naissance, taille et poids, journée, séances par semaine, objectif, poids visé ; puis le plan, calculé par l'estimation (C13 à C17). « Passer » est partout et garde ce qui est tapé : corps, journée, séances, pesée du jour, poids visé ; aucune cible ne se pose. Le geste retour revient d'une question, un double toucher n'en saute aucune, une interruption reprend au même endroit. Passé ou fini, le parcours ne revient plus.
- **C24** Trois journées types, dont le total ne change pas :

|Journée|Assis au travail|Tâches debout|Marche|
|---|---|---|---|
|Plutôt assise|8 h|1 h|0,5 h|
|Plutôt debout|4 h|4 h|1,5 h|
|Très active|2 h|3,5 h|4 h|

Une séance compte pour une heure de musculation modérée ; l'écran le dit, et l'estimation permet de préciser le sport et sa durée.

### Étape 17

- **C25** À une femme, l'estimation propose « J'allaite », éteint : puis la naissance de l'enfant, de 0 à 48 mois, et « Aussi du lait infantile ». Le premier lancement le propose sous « Femme ». Sa dépense gagne chaque jour ce que le lait demande, selon l'âge de l'enfant en mois révolus :

|Âge de l'enfant|0|1|2|3|4|5|6 et plus|
|---|---|---|---|---|---|---|---|
|kcal par jour|440|470|490|510|530|580|460|

C'est l'énergie du lait, moins les 170 kcal que le corps prend dans ses réserves (FAO, OMS et UNU, 2004, tableau 7.2) ; en moyenne, les 500 kcal de l'Anses et de l'Efsa. Après six mois, l'enfant mange aussi autre chose ; après un an, l'écran dit que c'est un ordre de grandeur. Avec du lait infantile, la moitié, faute de mesure. L'écart de l'objectif ne porte pas sur le lait, et le plancher de C17 le contient ; un objectif de perte renvoie vers une sage-femme ou un médecin. Quand l'enfant grandit ou que l'allaitement s'arrête, et que la cible bouge d'au moins 50 kcal, l'accueil propose de la recalculer (C22).

```
bmr     = Mifflin-St Jeor : 10 × kg + 6,25 × cm − 5 × ans + (homme : 5 ; femme : −161)
          Katch-McArdle   : 370 + 21,6 × kg × (1 − masse grasse ÷ 100)
met     = table des activités ; course : max(3 ; 0,85 × 60 ÷ allure + 1,5), allure en minutes par km
loisirs = 24 − autres heures − heures de sport par semaine ÷ 7, à 1,4 MET
nap     = somme de (heures × met) sur 24 h ÷ 24
lait    = 0, ou ce que dit C25 à l'âge de l'enfant
dej     = bmr × nap + lait
cible   = arrondi(bmr × nap × (1 + écart) + lait)
P       = arrondi(kg × g/kg)     L = arrondi(kg × g/kg)     G = arrondi(max(0 ; cible − 4 P − 9 L) ÷ 4)
```

Exemples à tester, dont un profil fictif : homme, 80 kg, 180 cm, 30 ans, sans sport.

|Règle|Départ|Résultat|
|---|---|---|
|C1|P 150, L 70 ; de 2 000 à 1 800 kcal|Glucides de 193 à 143 g|
|C2|1 663 kcal, P 240, L 90|107 kcal de trop : 27 g de protéines ou 12 g de lipides|
|C6|300 g de lentilles cuites|375 kcal, contre 331 par les macros|
|C19|Profil fictif, objectif Sèche|1 780 × 1,377 = 2 451 ; −20 % : 1 961 kcal ; P 192, G 136, L 72|
|C25|Femme, 65 kg, 168 cm, 32 ans, sans sport, Maintien ; enfant de 2 mois|1 899 + 490 = 2 389 kcal ; à 5 mois, + 580 ; après 6 mois, + 460|
|C17|Cas 7 : 1 657 calculés|1 718 proposés : P 204, G 52, L 77|
|C21|Le lendemain, reste 371, plafond 200|1 961 + 200 = 2 161 kcal, G 186|

## 12. Recettes, favoris et frigo

Une recette est une entrée réutilisable, écrite pour tout le plat. Celles de la bibliothèque viennent d'une API gratuite ; tout ce qu'on en dit, calories, catégories, saison, est calculé sur l'iPhone.

### Étape 6

- **R1** Une recette a un nom, des lignes pour tout le plat, un nombre de portions et, s'il est pesé, le poids du plat cuit. Un repas enregistré est une recette d'une portion.
- **R2** Dans la feuille d'ajout, le + d'une de mes recettes note une part ; « Choisir ma part », dans ⋯, en règle le nombre ou le poids (R3). Noter à la portion : l'entrée prend les lignes divisées par les portions de la recette, valeurs relues dans les fiches, et les portions mangées.
- **R3** Noter au poids : portions = poids servi ÷ poids cuit × portions de la recette.
- **R4** Une recette se cherche et s'ajoute comme un aliment : les miennes d'abord, puis la bibliothèque (A18). Seule, elle nomme l'entrée et lui donne sa photo ; dans une entrée en cours, elle verse ses lignes pour une part.
- **R5** « Enregistrer comme recette » reprend les lignes d'une entrée, et le poids d'un plat pesé cuit (J37). Modifier une recette ne change aucun repas noté.
- **R6** Une étoile met un aliment ou une recette en favori, en tête de « Déjà utilisés ».

Exemple : 2 400 kcal, 4 portions, 1 200 g cuits ; 250 g servis font 0,83 portion et 500 kcal.

### Étape 14

```
GET https://www.themealdb.com/api/json/v1/1/search.php?f=a      de a à z : 790 recettes, 1,9 Mo, depuis la page
Une recette : idMeal, strMeal, strCategory, strInstructions, strMealThumb, strSource, strIngredient1 à 20, strMeasure1 à 20. En anglais.
Ni portions, ni durée. Les adresses officielles se lisent librement ; rien n'autorise à republier ses textes ni ses photos :
aucun n'entre dans le dépôt, la construction ou l'export. Leur page demande un soutien pour une appli publiée sur un magasin.
```

- **R7** L'onglet Recettes, de haut en bas : recherche et filtres ; « Scanner mon frigo » ; « De saison en décembre », ses fruits et légumes puis ses recettes ; « Selon ton envie », huit tuiles ; une rangée de recettes pour une envie. Une rangée en montre dix, « Tout voir » le reste ; vide, elle ne se montre pas. Toucher un fruit ou un légume cherche son nom. L'étoile, en haut, ouvre « Mes recettes » (R12) et « Ajouter une recette », à créer ou d'après un lien.
- **R8** La bibliothèque se télécharge en arrière-plan, une fois le pack arrivé (P11), ou tout de suite si l'onglet s'ouvre : 26 lectures, une à la fois. L'onglet dit alors « Les recettes arrivent : 12 lettres sur 26. » Coupée, elle propose déjà ce qui est arrivé et reprend à la lettre manquante. Elle se relit une fois par mois au plus, et marche ensuite sans réseau.
- **R9** Deux tables du dépôt la rendent lisible : `data/ingredients.csv` et `data/recettes.csv`. Une recette absente de la seconde, ou dont un ingrédient ou une quantité ne se lit pas, ne s'affiche pas. `npm run recettes` télécharge la bibliothèque dans `.cache/`, joue sur elle les mêmes fonctions que l'appli, liste ce qui manque et refuse une part hors de 80 à 1 300 kcal ou de 0,3 à 6 kcal par gramme ; une sauce ou une boisson n'a que le plafond de 1 300 kcal. Une recette dont la part serait fausse de plus d'un quart sans que la table y puisse rien n'entre pas : friture comptée entière, eau de cuisson jetée, riz déjà cuit, ingrédient principal absent. Une recette dont les étapes demandent un ail, un oignon, une échalote ou un poireau que sa liste oublie n'entre pas non plus : `npm run recettes` la refuse si elle est admise en low FODMAP, telle quelle ou adaptée.
- **R23** Un aliment venu d'ailleurs, du frigo, d'un lien ou de mes recettes, prend la ligne d'`ingredients.csv` qui a son code Ciqual en `cru` ou en `servi`, sinon celle dont la `base` est son nom (I6) ; à plusieurs, la plus précise. Un nom plus précis que la table y mène aussi : une qualité (« oignon jaune », « crème fraîche »), un morceau (« pavé de saumon »), un autre mot (« salade verte » pour la laitue, « entrecôte » pour le bœuf). L'ingrédient commence toujours le nom, et la suite n'en fait rien d'autre : « crème dessert », « salade grecque », « poulet à l'ancienne » n'y mènent pas. Chez Ciqual, ce qui suit la virgule est une précision, sauf une préparation : sauce, cuisiné, farci, mariné. Un plat ne se reconnaît qu'à son code Ciqual, sauf un bouillon, et une charcuterie n'est pas sa viande. Sans ligne, il n'est ni de saison, ni low FODMAP, et il compte comme manquant.
- **R10** Chaque ingrédient devient un aliment Ciqual et un poids pour une part, servi : grammes crus ÷ portions × calories crues ÷ calories servies. Les calories sont ainsi celles des ingrédients crus, le poids celui qu'on pèse dans l'assiette, et les macros celles des fiches servies, comme dans le journal. Un ingrédient cité deux fois fait une ligne. Le poids d'une part est la somme de ses lignes.
- **R11** La fiche montre photo, nom, minutes, portions, source avec son lien, catégories, calories et macros d'une part, puis « Ingrédients » ou « Étapes ». « Pour 2 portions », en tête des ingrédients, règle combien on cuisine, de 1 à 50 : les poids de la liste, crus, suivent ; les valeurs de la fiche restent celles d'une part. « Ajouter au soir » note une part, servie, dans la section du moment ou celle d'où l'on vient ; dessous, « Il te restera 297 kcal », ou « 120 de trop » ; « au plus » et « au moins » si une valeur manque (J19). Ensuite, l'accueil montre le repas, et « Annuler » le retire. Ouverte depuis la feuille d'ajout, elle verse ses aliments dans l'entrée en cours, « Ajouter à ce repas », et la feuille revient.
- **R12** « Mes recettes » réunit les miennes, celles d'un lien, celles enregistrées d'un repas (R5), celles de la bibliothèque que j'ai modifiées, et les étoilées. Toutes sauf les étoilées sont dans la table `recipe` ; une recette modifiée remplace l'originale dans la recherche et garde son étoile, sa photo et ses étapes. Noter ou étoiler une recette ne la recopie pas : `recipe_star` garde son numéro. La dernière notée passe d'abord, puis les jamais notées, la dernière étoilée devant. Une étoilée est aussi dans « Favoris » de la feuille d'ajout, après les aliments et mes recettes ; son + en note une part, adaptée si « Low FODMAP strict » est allumé ; tant que la bibliothèque n'est pas là, « Les recettes se chargent une fois, avec du réseau. » Supprimer une des miennes laisse son image aux repas notés.
- **R13** « Coller un lien » lit une recette de n'importe quel site avec Claude (I22), l'affiche pour accord, portions et poids à corriger, la passe par R10 comme les autres, puis la range dans « Mes recettes ». Ses étapes ne se recopient pas : « Voir les étapes sur marmiton.org » ouvre la page. Sa photo est celle de l'utilisateur, sinon ses aliments. Une adresse sans https:// se complète ; ce qui n'en est pas une se dit sans appel. Chaque ingrédient montre ce que la page écrit, ses grammes crus et l'aliment retenu.
- **R14** Les étapes sont en anglais à l'origine. Avec une clé et du réseau, ouvrir « Étapes » les traduit une fois (I21) et range la traduction à côté de la recette, dans le Cache (D16) ; elle se refait si le texte change. Sinon elles s'affichent en anglais, et l'appli le dit.

```
ingredients.csv   cle;nom;base;cru;servi;ml;piece;mesures;placard;saison;fodmap          946 lignes, une par nom d'ingrédient
aubergine;Aubergine;aubergine;20053;20002;;300;;0;Aubergine;aubergine
beef;Bœuf;bœuf;6254;6255;1;;slice=60,ml=10;0;;bœuf
garlic;Ail;ail;11000;11000;;5;bulb=50;1;;ail
tomato puree;Concentré de tomate;concentré de tomate;20068;20068;1.1;;tin=140;1;;concentré de tomate

recettes.csv      id;titre;portions;minutes;genre                                          730 lignes ; les 60 écartées et leur raison, à la fin
53006;Moussaka;4;30;plat
```

|Colonne|Sens|
|---|---|
|`cle`|Le nom chez TheMealDB, en minuscules. Il donne aussi l'image de l'aliment|
|`base`|L'aliment pour le frigo : « chicken thighs » et « chicken breast » sont « poulet » (F6)|
|`cru`, `servi`|Codes Ciqual, avant et après cuisson ; les mêmes si rien ne cuit|
|`ml`, `piece`, `mesures`|Grammes d'un ml, pour les cuillères et les tasses ; d'une pièce ; d'une mesure nommée|
|`placard`|1 : proposé d'office dans les placards (F5)|
|`saison`, `fodmap`|Le nom dans `v2/reference/saisons.json` et dans `v2/reference/fodmap.csv` ; vide : ni saison, ni classement|
|`portions`, `minutes`|Lues dans les étapes quand elles y sont, sinon estimées ; vérifiées par R9. Les minutes : préparation, cuisson et le plus court repos demandé, sauf s'il dure une nuit|
|`genre`|plat, entrée, soupe, salade, accompagnement, petit-déjeuner, dessert, pain, sauce, boisson|

Mesures communes : cuillère à café 5 ml, à soupe 15 ml, tasse 240 ml, once 28 g, livre 454 g, pincée ou trait 0,5 g, pinte 480 ml, « au goût », « pour servir » ou « pour graisser » 1 g, fourchette « 2-3 » : le milieu. Une mesure écrite dans la table passe devant ; une boîte, une botte ou une tranche sans son poids ne se lit pas. Sur les 8 152 quantités, 24 % sont en poids, 38 % en cuillères ou en tasses, 30 % en pièces, 7 % au goût. Cent poids de pièce couvrent 83 % des pièces, deux cents 92 %.

Exemple de R10, la moussaka 53006, quatre parts : bœuf 500 g, aubergine 300, yaourt 150, œuf 50, parmesan 15, tomate 400, concentré 66, pomme de terre 350. Une part : 429 g, 463 kcal, P 34, G 24, L 24 ; dont bœuf 112 g et aubergine 63 g.

### Étape 15

- **R15** Une catégorie se calcule depuis les lignes d'une part, jamais d'après le site. Une valeur inconnue empêche les catégories qui en dépendent ; une famille inconnue ou un plat pas détaillé, Végétarien et Méditerranéen.

|Catégorie|Règle, pour une part|
|---|---|
|Protéiné|20 % des calories viennent des protéines, et 20 g au moins|
|Riche en fibres|7,5 g au moins, le quart du repère du jour, et 1,5 g pour 100 kcal|
|Léger|1,25 kcal par gramme au plus, et 400 kcal au plus|
|Végétarien|Ni viande, ni charcuterie, ni poisson, ni gélatine, ni graisse ou sauce d'animal : saindoux, nuoc-mâm, sauce d'huître, Worcestershire. Un bouillon qui ne se dit pas de légumes l'empêche|
|Poisson|50 g au moins de poisson ou de fruits de mer|
|Méditerranéen|75 g au moins de légumes, légumes secs ou fruits ; pas d'autre matière grasse ajoutée que l'huile d'olive ; ni viande rouge, ni charcuterie ; pas un dessert|
|Low FODMAP|R16|
|De saison|R18|
|15 min au plus|Ses minutes|
|Dessert|Son genre|

- **R18** Une recette est de saison quand elle a un fruit ou un légume frais du mois, et aucun hors saison, d'après `v2/reference/saisons.json`. Un aliment de plus de neuf mois ne suffit pas à lui seul. Conserves, surgelés, secs, jus, herbes, ail, oignon et agrumes ne comptent pas, même si la table leur donne une saison ; l'échalote et le poireau comptent. Au retour au premier plan dans un nouveau mois, la saison se recalcule (D5).
- **R19** La recherche porte sur le titre, puis les ingrédients, sous leur nom ou leur `base` (« pâtes » trouve les spaghettis), puis les catégories, et rend les recettes dans cet ordre, avec le moteur d'A8 : dès deux lettres, moins de 100 ms ; avant, toutes les recettes. Une faute ne se tolère que si aucune recette ne porte les mots tels quels ; à défaut de tous les mots, celles qui en ont le plus.
- **R20** Les filtres : « Low FODMAP strict », catégories, temps, « Tient dans ce qu'il me reste », « De saison », « Faisable avec mon frigo ». Le bouton compte en direct : « Voir 12 recettes ». Une recette les passe tous, et une valeur inconnue ne passe pas le filtre qui la lit. À zéro, il est grisé et l'appli propose d'enlever le filtre qui bloque le plus : « Sans “15 min” : 8 recettes » ; à égalité, jamais « Low FODMAP strict ». « Enlever les filtres » le garde aussi, sauf s'il reste seul, dans les résultats comme dans « Avec mon frigo ». Sans cible, « Tient dans ce qu'il me reste » est grisé ; frigo vide, « Faisable avec mon frigo » aussi : la feuille dit pourquoi. « Low FODMAP strict » se garde et vaut partout où l'appli propose une recette ; les autres s'oublient en quittant l'onglet.
- **R21** Partout où un plat se propose : photo, nom, calories d'une part, minutes, et deux catégories au plus, celle du filtre d'abord. Après celle du filtre, elles suivent l'ordre du tableau de R15. Les résultats se trient par pertinence, calories, protéines ou temps, une valeur inconnue en dernier.
- **R22** Les suggestions suivent le moment. « Recettes sous 920 kcal » ouvre les résultats filtrés sur le reste du jour et sur le genre : petit-déjeuner le matin ; plat, soupe, salade ou entrée ensuite. Une rangée montre d'abord ce qui va au moment, puis le reste. Les rangées changent d'ordre chaque jour, pas pendant la journée, et l'envie qui a la sienne change aussi, les huit à tour de rôle. Pains, sauces et boissons se cherchent, mais ne se proposent pas.

Mesuré, pour R18 : de 25 recettes en avril et en mai à 219 en septembre ; 114 en décembre.

Low FODMAP :

Strict : zéro ail, zéro oignon, même en petite quantité, et rien qui ne soit pas connu comme pauvre.

- **R16** Une recette est « Low FODMAP » si chacun de ses ingrédients est admis par `v2/reference/fodmap.csv` : `oui` ; `plafond`, sans dépasser son poids pour une part ; `etiquette`, avec un rappel sur la fiche, « Vérifie : moutarde sans ail ni oignon ». Un `non`, un ingrédient absent de la liste, un libellé vague ou un poids inconnu suffit à la refuser ; un nom qui dit ail, oignon, échalote ou poireau aussi, où que la table range l'aliment. Le plafond vaut pour toute la part : le même aliment à deux endroits s'additionne. Toucher l'étiquette montre le contrôle : « 7 sur 7 », ingrédient par ingrédient, puis « Toujours écartés » ; pour une recette refusée, il s'ouvre du bas de la fiche, « 5 sur 8 ». « Modifier » permet d'écarter ou de réadmettre un aliment ; réadmis, il garde son plafond et son étiquette à lire. L'étiquette ne se met jamais sur un produit scanné.
- **R17** Une recette refusée a une « version low FODMAP » si `v2/reference/echanges.csv` lève tous ses refus en trois changements au plus : retirer l'ail et l'oignon, prendre un lait sans lactose, des pâtes sans gluten… Ail et oignon font deux changements ; le même aliment à deux endroits, un seul. La farine ne se remplace pas dans un pain. Ce qui se retire sans remplaçant pèse au plus le quart du plat : une soupe à l'oignon n'a pas de version. Avec le filtre, elle vient après celles qui passent telles quelles, sous « En changeant 1 à 3 choses », et sa carte dit quoi. Sa fiche s'ouvre alors sur cette version : ancien nom barré, calories et catégories refaites ; « Ajouter » la note ainsi. Au-dessus des étapes, ou du lien vers la page, une ligne rappelle ce qu'elles ne savent pas : « Étapes de la recette d'origine. À changer : ail, retiré ; miel, sirop d'érable. » L'interrupteur revient à l'originale. Elle porte « Low FODMAP adaptée », jamais « Low FODMAP ».

|Mesuré sur les 730 recettes affichées|Recettes|
|---|---|
|Telles quelles|12|
|Avec un changement au plus|49|
|Avec trois changements au plus|129|

La fiche rappelle : « Cette liste est générale : ta tolérance se règle avec un médecin ou un diététicien. » Aucune mention « certifié », aucun logo : ces listes viennent de pages publiques, pas de l'appli de Monash University.

### Étape 16

Une photo dit ce qu'il y a ; l'appli dit ce qu'on peut en faire. Elle ne dit pas combien il en reste.

- **F1** « Scanner mon frigo » ouvre l'appareil photo d'iOS (I5). « + » ajoute une photo, quatre au plus : la porte, un bac, un placard ; elle seule part chez Claude, et la liste se complète. Un autre jour, un nouveau scan commence. Pendant la lecture : « Claude regarde ton frigo… ».
- **F2** Claude nomme les aliments et dit où ils sont (I20), jamais leur poids ni leurs calories. L'appli rapproche chacun de la base (I6) et affiche ses calories pour 100 g, crues ; sans fiche, « ? » : une entrecôte sert aux recettes de bœuf sans en prendre les calories.
- **F3** La photo s'affiche en entier, sur toute la largeur. Un cadre arrondi entoure chaque aliment, de 44 px au moins. Les quatre plus grands ont une étiquette pastel, avec image, nom et calories ; les autres, leur nom. Une étiquette se pose contre son cadre, un nom plutôt dedans. Deux ne se chevauchent pas : celle qui n'a pas de place n'est que dans la liste. Toucher un cadre ouvre l'aliment, à corriger ou à retirer.
- **F4** « Dans mon frigo » liste ce qui a été vu ; deux variétés d'une même `base` font une ligne. × retire, avec « Annuler » ; « Ajouter un aliment » cherche (A8) ; corriger un nom s'en souvient (I10). La liste reste jusqu'au prochain scan, avec sa date ; après cinq jours : « Vu il y a 6 jours. Toujours bon ? ».
- **F5** « Toujours dans mes placards » part des ingrédients marqués `placard`, à retirer ou à compléter, les plus cuisinés d'abord. Ils se rangent une fois, dès que la table est lue, et après l'import d'une sauvegarde qui n'en a jamais eu ; vidés, ils le restent. Sel, poivre et eau y sont toujours. Un aliment des placards ne compte jamais comme manquant.
- **F6** Une recette est faisable selon ce qui manque : chacun de ses ingrédients dont la `base` n'est ni dans le frigo, ni dans les placards. « Tout est là », puis « Il manque 1 ou 2 choses », nommées. Au-delà de deux, elle ne s'affiche pas. À égalité, celle qui utilise le plus d'aliments du frigo passe devant. Vingt par groupe, puis « Voir plus ».
- **F7** Les filtres et « Low FODMAP strict » valent aussi ici ; dans une version low FODMAP, c'est le remplaçant qui peut manquer.
- **F8** Le dernier scan, état et cadres, vit dans `app_state`, hors de la file des repas, jusqu'au suivant ; ses photos sont avec les autres (D12). L'ancien contenu reste jusqu'à la première réponse. Laissé en route, il reprend au retour du réseau, sans repayer une photo déjà lue. Sans clé ou sans réseau, la liste se compose à la main et les recettes faisables marchent.

Mesuré avec le frigo de la maquette et une quarantaine de produits de placard : 14 plats sans rien acheter, 56 avec une chose, 101 avec deux.

## 13. Poids, progrès et analyse

Le suivi informe, sans juger ; il ne change une cible que si l'utilisateur l'a demandé. Rien de ce qu'il affiche n'est enregistré : tout se recalcule.

### Étape 8

- **S1** Une pesée par jour, au dixième, à la main ; une nouvelle remplace celle du jour, et « Annuler » la rend. Trois gestes depuis l'accueil : Analyse, « Peser », « Enregistrer ». Un grand nombre propose le dernier poids, clavier ouvert : la frappe le remplace, − et + l'ajustent de 0,1 kg. Une masse grasse, facultative, se note avec elle (S25), sans geste de plus.
- **S2** « Corps », dans Analyse, trace le poids dès deux pesées, avec le poids visé, par une courbe lisse qui passe par chaque pesée sans rien inventer entre deux. L'IMC est à côté du poids, situé sur son échelle (S24), avec la taille qui a servi : la toucher ouvre l'estimation. S'il en manque une : « ? », ce qui manque et « Compléter ». Sans poids visé, la carte Poids n'a pas de barre.
- **S3** Les moyennes portent sur les 7, 30 ou 90 derniers jours finis, sans les jours vides ou incomplets, macro inconnue comprise ; leur nombre s'affiche. La cible moyenne porte sur les mêmes jours ; sans jour complet, sur toute la période.
- **S4** Un diagramme compare mangé et budget, jour par jour, la lettre du jour sous chaque barre sur 7 jours. Ce qui dépasse est hachuré à partir de la ligne du budget, et la légende dit « De trop » ; un jour incomplet est gris et pâle. Un jour en attente ou inconnu y dit « ? » ou « au moins », macros comprises.
- **S8** L'estimation compte ses sports avec les MET 2024 du tableau. Les tests de C13 gardent les valeurs d'origine.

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

### Étape 9

- **S10** Le score du jour va de 0 à 100. Il se calcule sur l'iPhone, jamais par l'IA, et ne s'enregistre pas. La seconde page de l'accueil le montre dans la jauge à blocs, en gris (J25) ; la toucher ouvre le détail de ses cinq parts.

|Part|Points|Tous les points|Aucun|
|---|---|---|---|
|Calories|40|De 90 à 110 % du budget|À 50 % et à 150 %|
|Protéines|25|Dès 90 % de la cible|À 0 g|
|Fibres|15|Dès 30 g|À 0 g|
|Sucres|10|Jusqu'à 100 g|À 200 g|
|Sel|10|Jusqu'à 5 g|À 10 g|

Entre les deux, en ligne droite ; chaque part s'arrondit à l'entier. Fibres, sucres ou sel inconnus : la part sort du compte, le score se ramène à 100 et la carte le dit. Sans cible, sans repas, avec un repas en attente, ou calories ou protéines inconnues : pas de score, et la raison.

- **S13** L'écran Pesées les liste par mois, chacune avec son écart à la précédente et sa masse grasse si elle en porte une ; on y ajoute une date passée, on corrige, on supprime, on choisit l'objectif, en poids ou en masse grasse (S25).
- **S14** La courbe se lit sur 90 jours, 6 mois, 1 an ou tout. « Variations » compare la dernière pesée à celle d'il y a 7, 30 ou 90 jours, à 3, 7 ou 15 jours près ; sinon « ? ». Avec un objectif, la carte du haut dit la part du chemin faite, au-dessus de sa barre.
- **S15** Le diagramme de S4 partage chaque barre entre les trois macros, à 4, 4 et 9 kcal par gramme ; ce qu'une macro inconnue empêche de partager reste gris. Au-dessus du budget, les trois se partagent sa hauteur, dans leurs proportions ; ce qui est de trop n'est attribué à aucune. Sur 90 jours, treize barres d'une semaine : la moyenne des jours complets face au budget des mêmes jours. L'écart avec la période d'avant s'affiche si elle a des jours complets.

|Règle|Départ|Résultat|
|---|---|---|
|S10|1 900 kcal sur 1 961, P 150 sur 192, fibres 20, sucres 60, sel 6|40 + 22 + 10 + 10 + 8 = 90|
|S10|Le même jour, sucres inconnus|80 sur 90, ramenés à 89|
|S14|84 kg il y a 58 jours, 81,5 il y a 13, 80 aujourd'hui|7 jours « ? », 30 jours « ? », depuis le début −4 kg|

### Étape 12

- **S17** Chaque aliment a une famille : à l'import de Ciqual, dans le pack, à la lecture d'un produit. `src/core/family.ts` porte `v2/reference/familles.mjs` et corrige une soixantaine d'aliments que Ciqual range ailleurs : un poisson cuit n'est pas un plat, une galette végétale est une protéine végétale, le lait de coco est une matière grasse, une boisson sans alcool n'est pas un alcool, un citron ou son jus assaisonne et ne fait pas une portion de fruit. Un aliment créé à la main choisit la sienne, sans obligation. Une ligne sans famille, ou un plat pas détaillé (`dish`), ne compte dans aucun repère.

### Étape 17

L'analyse décrit, elle ne note pas. Elle part des familles d'aliments, donc des plats décomposés.

- **S16** L'onglet Analyse remplace Progrès, en deux vues. « Assiette » : style, origine des protéines, trois curseurs, puis les calories par jour (S4, S15) et les macros en moyenne (S3). « Corps » : poids, IMC, courbe, variations et pesées (S1, S2, S13, S14). « Peser », en tête des deux vues, garde S1 à trois gestes : Analyse, « Peser », « Enregistrer ». En tête de l'Assiette, une seule période, écrite en dates : les 7, 30 ou 90 derniers jours finis. La toucher ouvre le choix ; elle vaut pour toute la vue et pour les repères, et revient à 7 jours quand on quitte l'onglet. À droite, l'assiette du dernier repas de la période qui a une photo, la sienne ou celle de sa recette ; sinon rien.
- **S18** L'analyse porte sur les jours complets (S3) et demande 4 jours sur 7, 15 sur 30 ou 45 sur 90, et 60 % des calories dans une famille connue. Sinon elle dit ce qui manque. Une ligne sans famille compte avec les plats pas détaillés ; s'il manque des jours et du détail, les jours se disent d'abord. Les fois et les grammes par semaine se ramènent à sept jours ; l'écran dit combien de jours comptent, « 5 jours comptés sur 7 ». « Voir ces repas » liste ceux qui ont un plat pas détaillé ou une ligne sans famille, vingt au plus, le plus lourd d'abord ; en toucher un l'ouvre.
- **S19** « D'où viennent tes protéines » partage les protéines de famille connue en six : végétal, poisson, volaille, laitages, œufs, viande rouge et charcuterie. Les parts font 100. Gâteaux, sauces, matières grasses et boissons, jus à part, n'y entrent pas : leur famille ne dit pas d'où elles viennent. Une part montre une image si elle y tient. Rien à partager : « Rien de noté ne dit d'où elles viennent. »
- **S20** Trois curseurs, chacun avec un point plein pour la période et un point creux pour celle d'avant. Poisson ou viande : fois où l'un ou l'autre atteint 50 g dans une section ; ni l'un ni l'autre, le point est au milieu et la phrase le dit. Végétal ou animal : part des protéines animales. Léger ou riche : calories par gramme, boissons exclues, de 0,8 à 2. Rien de mesurable : « ? », sans point.
- **S21** Un titre dit le style, en deux parties au plus, d'après le tableau. Il décrit la période, sans adjectif de valeur. Rien ne dit d'où viennent les protéines : « Varié ».
- **S22** Neuf repères se comptent, d'après le tableau. Un repère se juge sur la valeur affichée. Atteint : une coche. Sinon : un cercle pointillé, la valeur et le repère. Sans matière grasse ajoutée, l'huile d'olive ne se juge pas ; une ligne sans poids donne « au moins ». « 7 repères sur 9 » ouvre leur liste : les atteints d'abord, puis les autres, dans l'ordre du tableau.
- **S23** Deux pistes au plus : les repères manqués de plus loin, en part du repère. Chacune dit ce qui changerait, « Légumes secs : + 1 repas », et propose une recette de la bibliothèque, une autre chaque jour : de saison d'abord, conforme à « Low FODMAP strict » s'il est allumé, d'un tiers du budget au plus. Une part y apporte 80 g de légumes ou de fruits, 75 g de légumes secs, 35 g de céréales complètes, 30 g de fruits à coque, 50 g de poisson ou 5 g d'huile d'olive, et rien dont le repère est dépassé. Ce qui dépasse se remplace, « Viande rouge : 180 g à remplacer », par une recette de poisson, de volaille ou de légumes secs. Sans recette possible, un aliment : carotte, orange, lentilles (pois chiches en boîte rincés avec « Low FODMAP strict »), quinoa, noix, sardines, huile d'olive, poulet. Le poisson ne se propose pas à qui n'a mangé ni viande ni poisson. Toucher la recette ouvre sa fiche ; toucher l'aliment cherche ses recettes. Rien à dire : pas de piste.

|S21, première partie|Quand|
|---|---|
|Méditerranéen|6 repères sur 9 au moins|
|Végétarien|Viande et poisson : 1 % des protéines au plus|
|Pescétarien|Viande : 1 % au plus ; poisson au-dessus|
|Flexitarien|Viande : 15 % au plus|
|Carné|Viande : 30 % au moins|
|Varié|Sinon|

Viande : rouge, volaille et charcuterie. La seconde partie est la première vraie : « végétarien » ou « pescétarien », après « Méditerranéen » ; « côté poisson », si le poisson apporte autant de protéines que la viande, jamais après « Végétarien » ni « Pescétarien » ; « léger », à 1,25 kcal par gramme au plus ; « riche », au-dessus de 1,45. Aucune : le titre n'a qu'une partie.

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

- **S24** L'IMC se lit sur une échelle : le repère de l'OMS pour un adulte, de 18,5 à 25, y est en sauge, le reste vide, et un point dit où j'en suis. Elle va de 15 à 35 ; au-delà, le point reste au bord ; sans taille ou sans poids, pas de point. Dessous, ce que ce repère fait en kilos pour ma taille, arrondi vers l'intérieur : « Repère : de 18,5 à 25, soit de 60 à 81 kg ». Il se juge sur l'IMC affiché, au dixième : « Dans le repère », ou l'écart en kilos, « 3 kg au-dessus », sans adjectif. L'écran rappelle que l'IMC ne distingue pas le muscle de la graisse.
- **S25** L'objectif se choisit en kilos ou en pourcentage de masse grasse. Une pesée peut porter une masse grasse, de 3 à 60 %, au dixième ; celle d'une pesée déjà notée ce jour-là se voit et reste tant qu'on n'y touche pas ; vidée, elle redevient inconnue. L'objectif se choisit dans Pesées, que « Visé » ouvre depuis « Corps » ; passer de l'un à l'autre n'efface aucune valeur. « Corps » bascule entre « Poids » et « Masse grasse » : même courbe, mêmes périodes, mêmes variations et même chemin parcouru (S14), sur les pesées qui la portent ; il s'ouvre sur l'objectif choisi, sinon sur « Poids », et dit la masse maigre de la dernière mesure. Une masse grasse visée dit ce qu'elle fait en poids à masse maigre égale : « 15 %, soit 76,5 kg si ton muscle ne bouge pas ». La dernière mesure sert à l'estimation (C10) ; l'objectif, lui, ne change aucune cible.

|Règle|Départ|Résultat|
|---|---|---|
|S24|180 cm, 85 kg|IMC 26,2 ; de 60 à 81 kg ; « 4 kg au-dessus »|
|S25|80 kg, 18,7 % ; 15 % visés|65 kg de masse maigre ; « soit 76,5 kg »|

## 14. Données et état

`reference/schema.sql` est la base de départ : quinze tables, trois vues, chacune commentée avec sa première étape. La version 2 ajoute la table `ai_call` (I19) et la colonne `analysis.checked` (I18). La version 3 (D14) ajoute les tables `food_part`, `recipe_star` et `stock`, et de quoi retenir la famille, la photo et la provenance d'un aliment ; la bibliothèque et les images vivent à côté, et se retéléchargent. Les tables `workout` et `water` ne servent plus ; une vieille sauvegarde qui les remplit s'importe quand même.

### Étape 1

- **D1** À la création, exécute `schema.sql` en entier ; ensuite, une migration numérotée par changement (`user_version`), dans une transaction. À chaque ouverture, `PRAGMA foreign_keys = ON` d'abord. `journal_mode = WAL` est sans effet dans le navigateur.
- **D2** Un écran écrit dans SQLite, puis relit, totaux compris, par les vues. `zustand` ne garde que l'état d'écran.
- **D3** À l'ajout, la ligne copie les valeurs de `food_current`, corrections comprises, et ne les relit plus.
- **D4** Une saisie interrompue se retrouve à la réouverture (`draft.*`) ; la validation l'efface. Une correction et une recette à la portion rouvrent leur feuille ; quittées exprès, elles ne rouvrent rien. Une pesée tapée se retrouve aussi, masse grasse comprise. Une saisie laissée sur un écran que l'appli n'a plus s'oublie au lancement.
- **D5** Le jour est la date locale. Au retour au premier plan, si elle a changé, l'accueil passe à aujourd'hui.

### Étape 2

- **D6** « Exporter » écrit la base dans `kcalculator-AAAA-MM-JJ.db`, sans clé ni photos, et ouvre la feuille de partage (`navigator.share`), sinon télécharge. Réglages montre la date du dernier export et en propose un autre passé 30 jours.
- **D7** « Importer » contrôle le fichier dans une base provisoire (intégrité, tables, `user_version`), annonce ses entrées et ses dates, demande confirmation, puis remplace tout. Au moindre échec, la base en place reste. Un fichier plus ancien passe par les migrations.
- **D8** « Sources » cite « Anses. 2025. Ciqual French food composition table 2025. doi:10.5281/zenodo.17550133 » (CC BY 4.0), Open Food Facts (ODbL, photos CC BY-SA), TheMealDB pour les recettes et les photos d'aliments, l'Ademe pour les saisons, Manrope (OFL), le Compendium 2024 pour les sports, la FAO et l'OMS pour l'allaitement. Mets les mêmes mentions dans `README.md`. L'écran ouvre `public/licences.txt` : chaque bibliothèque embarquée, sa version et sa licence, avec le texte d'Apache 2.0 pour zxing-cpp et SQLite Wasm, et celui de l'OFL pour Manrope.
- **D9** Au premier lancement, demande le stockage durable (`navigator.storage.persist()`). Réglages dit s'il est accordé et prévient que supprimer l'icône efface les repas, et que la sauvegarde ne contient pas les photos de repas.
- **D10** Ouverte dans Safari sur iPhone, l'appli n'affiche que l'écran Installer : Safari et l'appli installée ne partagent pas leurs données.
- **D11** Une nouvelle version se charge en arrière-plan, puis un bandeau propose « Recharger ». Jamais de rechargement pendant une saisie.

### Étape 4

- **D12** Une photo réduite se range dans IndexedDB ; la base garde son nom. Au lancement, efface celles que ni une entrée, ni une recette, ni un lien lu pas encore enregistré, ni le dernier scan du frigo (F8) ne cite. Une copie ne la reprend pas. Une image absente ou abîmée laisse place à celles des aliments (A19).

### Étape 9

- **D13** Une base disparue ne rouvre pas vide sans le dire : « Tes repas ne sont plus sur cet iPhone. », puis « Importer une sauvegarde » ou « Repartir de zéro ». Les photos de repas encore là se retrouvent après l'import.

Hors de la base, dans le `localStorage` de l'appli installée : la clé Claude (I1), le parcours déjà vu ou en cours (C23), le témoin d'une base créée (D13).

### Étape 12

- **D14** `v2/reference/migration-3.sql` devient la migration 3, en une fois, à l'étape 12. Une sauvegarde en version 1 ou 2 s'importe et passe par elle ; un ancien goûter y reste un goûter. Elle ajoute aussi la masse grasse d'une pesée (S25), `weighing.body_fat`.

### Étape 13

- **D15** Les images vues se gardent dans IndexedDB, 50 Mo au plus ; au-delà, celles qui n'ont pas servi depuis le plus longtemps s'effacent. Elles ne vont ni dans la base ni dans l'export. Réglages, « Stockage », dit ce qu'elles pèsent et les vide.

### Étape 14

- **D16** La bibliothèque vit dans le Cache `kcal-recettes`, comme le pack : textes, adresses des photos et traductions. Elle se lit en mémoire dès qu'une recherche, une carte du journal ou l'onglet en a besoin, et se calcule en moins de 300 ms. La base n'en garde que le numéro ; pour une recette modifiée, son titre, ses lignes et ses minutes ; jamais ses étapes ni sa photo. Cache perdu, tout se recharge avec le réseau.
- **D17** L'export est la base (D6) : il contient en plus frigo, placards, étoiles et mes recettes. Aucun texte de la bibliothèque, aucune image, aucune photo de frigo.

## 15. Technique et installation

Une page statique en React et TypeScript, hébergée sur GitHub Pages ; la base SQLite vit dans l'iPhone.

```
src/core/     calcul pur : nutrition, recherche, mesures, budget, estimation, jauge, décomposition, familles, catégories,
              saison, low FODMAP, faisabilité, analyse. Aucun appel au navigateur
src/db/       schéma, migrations, requêtes, derrière une interface Db : worker SQLite dans l'appli, node:sqlite dans les tests
src/off/      Open Food Facts          src/scan/     caméra et codes-barres
src/ai/       appels à l'IA            src/ui/       écrans
src/recipes/  lecture de TheMealDB, Cache, tables          data/      ingredients.csv, recettes.csv
scripts/      import-ciqual.ts (npm run ciqual), build-pack.ts (npm run pack), build-recettes.ts (npm run recettes),
              maquettes.ts (npm run maquettes), outils d'essai
public/       ciqual.sqlite, produits_fr.sqlite, icônes, manifeste, licences, manrope.woff2
              recettes.json : les deux tables et les trois listes, 260 Ko environ, en cache dès l'installation
e2e/          essais Playwright
doc/          ce document et sa référence, les plans, les choix
```

- **Base** : `@sqlite.org/sqlite-wasm` dans un worker, fichiers OPFS par `installOpfsSAHPoolVfs`, sans en-tête serveur à régler. Export par `exportFile` ; import par recopie du fichier contrôlé, dans une seule transaction. Une seule fenêtre à la fois. Repli automatique si OPFS manque : base en mémoire, recopiée dans IndexedDB après chaque écriture, même interface `Db`.
- **Schéma** : un script recopie `reference/schema.sql` dans `src/db/schema.ts`, et un test les compare.
- **Hors ligne** : `vite-plugin-pwa` met en cache l'appli, les `.wasm` et `ciqual.sqlite` (`maximumFileSizeToCacheInBytes` : 20 Mo). Rien ne vient d'un CDN. `zxing-wasm` va chercher le sien par défaut : règle `locateFile` avec `prepareZXingModule`.
- **Recettes et images** : Aucune bibliothèque de plus. Le service worker garde l'appli, Ciqual et `recettes.json` ; il ne touche pas aux images des autres sites. Une liste charge ses images à l'approche (`loading="lazy"`, taille fixée).
- **Mise en ligne** : GitHub Actions publie le dépôt `FlakoiaMc/Kcalculator` sur `https://flakoiamc.github.io/Kcalculator/`. `base: '/Kcalculator/'`, majuscule comprise, vaut pour les scripts, le manifeste et le service worker. Chaque envoi sur `main` publie, après contrôle. Le dépôt est public depuis le 25 décembre 2026 : ni clé, ni repas, ni nom.
- **Vérification** : `npm run verif` joue une copie du projet : `tsc --noEmit`, `node --test`, `vite build` et les règles de ce document, puis `playwright test`. Un essai qui casse se rejoue cinq fois au calme : jamais vert, il est cassé ; sinon il est instable, noté, et bloque à la seconde fois. Node lit le TypeScript sans dépendance si les imports de `src/core/` et `src/db/` portent leur extension (`./rounding.ts`, option `allowImportingTsExtensions`).
- **Outils** : `npm run essai -- <port> <motif>` joue les types, les tests et les seuls essais voulus ; `npm run planche -- <motif>` assemble les captures ; `npm run maquettes -- <motif>` compare l'appli à ses maquettes (partie 6) ; `npm run recettes` contrôle les tables de recettes (R9) ; `npm run regles` compare ce document et les essais. Le chantier type des agents est `.claude/workflows/chantier.js` ; son mode d'emploi, `CLAUDE.md`.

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
npm install
npx playwright install chromium webkit
npm run dev                                      # l'appli sur le PC
npm run verif                                    # types, tests, construction, essais
git push origin main                             # publie l'appli, après contrôle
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
- Ni félicitation, ni reproche, ni rouge : un score se constate, sans adjectif. N'encourage jamais à descendre sous une cible, ni à sauter un repas : une piste non plus.
- L'estimation porte la mention « Calcul à 12 % près. Il ne remplace pas un avis médical. »
- Boutons de 44 points au moins, taille de texte d'iOS suivie (`font: -apple-system-body`), texte VoiceOver partout : « Riz blanc, 150 grammes, 233 kilocalories ». Une couleur double toujours un mot ou une forme.
- Une erreur imprévue affiche un texte à copier (écran, code, message), sans clé ni photo.
- Montrer un aliment ou un plat demande son image, une fois, à TheMealDB ou à Open Food Facts, sans cookie ni page d'origine : ces sites voient ce que l'écran affiche. « Sources » le dit.
- Aucune mesure d'audience. L'écran de la clé dit ce qui part chez Anthropic : photo, phrase, photo du frigo, adresse ou étapes d'une recette, gardée environ 30 jours, sans entraînement sauf accord.

## 17. Étapes et recette finale

Tu vérifies chaque étape ; l'utilisateur essaie seulement le résultat.

Essais communs, dans Playwright : écran de 390 × 844, réseau coupé par `setOffline`, API simulées. Chromium pour tout, WebKit pour l'affichage. Regarde une capture de chaque écran, et compare à sa maquette celui qui en a une (partie 6). Un bouton dont l'écran n'existe pas encore ne s'affiche pas.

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

### Étape 8 : poids et progrès

**Contenu** : S1 à S4, S8, C21, C22, J23, J24.

**Vérifie** : scénario, étape 9, sans les séances ; moyennes et anneaux des jours, avec des jours vides et incomplets.

### Étape 9 : au plus près de Cal AI

**Contenu** : J25 à J28, J30, A14, A15, C23, C24, S10, S13 à S15, D13, langage visuel de la partie 6.

**Vérifie** : chaque écran plein et vide, à 320 px et en texte à 200 % ; le premier lancement passé, interrompu, refait à l'envers ; le score de cinq journées refait à la main ; Progrès sur un journal de deux ans ; photos de repas après rechargement, suppression, import et base disparue ; double toucher sur chaque bouton qui écrit.

### Étape 10 : la revue de l'utilisateur

**Contenu** : A16, I17 à I19, règles retirées de la partie 18.

**Vérifie** : trente phrases lues sans Claude, dictées sans ponctuation comprises ; une photo relue qui gagne, perd ou corrige une ligne ; une relecture qui échoue, refuse ou se coupe ; l'appli tuée entre les deux lectures, sans repayer ; chaque appel compté une fois, au bon prix ; plus une trace de ce qui est retiré, à l'écran comme pour VoiceOver.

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

**Vérifie** : 700 recettes affichées au moins ; l'exemple de R10 ; vingt plats présents aussi dans Ciqual, à 25 % près pour 100 g, et quatre à 40 % dont l'essai dit la raison (chili, moussaka, risotto, carbonara) ; chargement coupé puis repris ; onglet entier sans réseau ; lien lu, refusé, sans recette ; aucun texte ni photo de TheMealDB dans le dépôt, la construction ou l'export.

### Étape 15 : catégories, saison, low FODMAP

**Contenu** : R15 à R22.

**Vérifie** : chaque catégorie sur trois recettes refaites à la main ; aucune recette « Low FODMAP » avec ail, oignon, échalote ou poireau, sur les 790 ; un ingrédient inventé refusé ; versions adaptées en un, deux et trois changements ; saison des douze mois ; un filtre qui ne laisse rien.

### Étape 16 : le frigo

**Contenu** : F1 à F8, I2, I20.

**Vérifie** : réponses types, avec un cadre hors de l'image, retourné, vide ; étiquettes sans chevauchement avec trente aliments ; manquants comptés avec et sans placards ; scan sans réseau ; liste composée à la main ; frigo gardé après un export et un import.

### Étape 17 : l'analyse

**Contenu** : S16, S18 à S25, C25, D8.

**Vérifie** : exemples S18 à S23 ; cinq semaines types, une par style ; semaine incomplète ; plats pas détaillés ; pistes avec et sans low FODMAP ; « Corps » identique à Progrès.

### Recette finale, par l'utilisateur sur son iPhone

Une seule fois, en quarante minutes environ. Note d'abord un repas à la date d'hier.

- [ ] L'icône ouvre l'appli en plein écran. En mode avion aussi.
- [ ] Au premier lancement, sept questions donnent un plan ; « Passer » mène droit à l'accueil.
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
- [ ] L'accueil se balaie : calories et macros ; fibres, sucres, sel et score. Les anneaux se remplissent.
- [ ] « Décrire », dicté avec Siri, « Améliorer avec Claude » éteint : « deux œufs et cent cinquante grammes de riz » donne deux lignes.
- [ ] Réglages montre ce que les photos ont coûté.
- [ ] Le repas photographié montre sa photo sur sa carte et en tête de sa fiche.
- [ ] Une pesée ajoutée à une date passée apparaît sur la courbe.
- [ ] Exporter, supprimer une entrée, importer : elle revient.

Pour la V2 :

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
- [ ] Estimation, Femme, « J'allaite », enfant de 2 mois : 490 kcal de plus par jour, et l'écran dit pourquoi.
- [ ] Une sauvegarde de la V1 s'importe ; aucun jour passé n'a changé.

## 18. À lever, hors périmètre, décisions à confirmer

Ce qui n'est pas vérifié est ici, avec le test qui tranche et le repli à coder sans demander.

Levé pendant la construction, aucun repli nécessaire : codes Ciqual, classement et vitesse de la recherche, lecture et recherche d'Open Food Facts depuis une page web, colonnes de l'export, MET 2024 (19 valeurs adoptées). Reste ce que seul l'iPhone, ou une vraie clé, peut dire :

|Étape|À lever|Réussi si|Sinon|
|---|---|---|---|
|1|Poids des mesures de ménage|Valeurs plausibles|L'utilisateur les corrige à l'usage|
|2|OPFS dans l'appli installée|La base survit à une fermeture|Repli IndexedDB, choisi seul au lancement|
|2|Feuille de partage, choix d'un fichier, stockage durable|L'export se range dans Fichiers et se retrouve|Téléchargement simple|
|3|Scan en direct sur l'iPhone|Un code lu en moins de 2 s|« Prendre le code en photo » suffit : garde les deux boutons visibles|
|4|Appel direct à l'API|JSON valide, `stop_reason` `end_turn`|Revois clé et en-têtes|
|4|Coût réel|Champ `usage` sur 10 photos : 0,02 $ pièce|Réduis l'image ou change de modèle|
|4|Modèle pour la photo|Sonnet 5.6 et Haiku 5.5 se choisissent dans Réglages|Garde Sonnet|
|9|Émojis, police et fluidité d'iOS|Les écrans ressemblent aux captures|Ajuste tailles et graisses|
|11|Manrope avec les grandes tailles de texte d'iOS|Tout tient à 200 %|Police système, mêmes graisses|
|13|Images gardées sur l'iPhone|Encore là après deux jours|20 Mo au plus, et le dessin|
|14|Calories des recettes|Vingt plats à 25 % près de Ciqual|Revoir portions et codes ; masquer ce qui reste faux|
|14|`web_fetch` sur Marmiton, 750g et CuisineAZ, dont le `robots.txt` n'exclut pas la lecture des recettes|Trois pages sur quatre lues|Coller la liste d'ingrédients dans le même écran|
|15|Seuils des catégories|De 30 à 450 recettes chacune|Bouger le seuil, et le dire ici|
|16|Cadres de Claude sur une vraie photo|Huit sur dix au bon endroit|La liste seule, sans cadres|
|16|Coût d'un scan|0,03 $ par photo|Une seule photo, plus petite|
|17|Familles des produits réels|60 % des calories classées sur une vraie semaine|Demander la famille à l'ajout d'un plat|

**Hors périmètre** : Android, iPad, publication, autres langues, unités impériales, IA embarquée, Apple Santé, widget, rappels, montre, Whoop, rapport PDF, partage, Nutri-Score, acides gras saturés, alcool, et tout ce que la partie 5 écarte ; thème sombre, recettes inventées par Claude, menus de la semaine, liste de courses, quantités et dates de péremption du frigo, lecture directe de Marmiton (ni API, ni accès depuis une page web), App Store.

|Décision à confirmer par l'utilisateur|Par défaut|Sinon|
|---|---|---|
|Clé API Claude : environ 2 $ par mois, achat minimum de 5 $. Les abonnements Max, Ultra et Team incluent des crédits|Oui, collée à la fin|Tout marche, sauf photo, phrase et étiquette|
|Dépôt GitHub public, sans donnée personnelle|Oui : GitHub Pages est gratuit pour un dépôt public|Dépôt privé, avec GitHub Pro ou Cloudflare Pages|
|Noms anglais d'un produit hors ligne sur dix|Gardés|Refaire le pack depuis l'export français, 1,4 Go à télécharger|
|Nom sous l'icône|KCalculator|Calculator|
|iPhone sous iOS 17 au moins|Oui|Mettre iOS à jour|
|Goûter|Dans Midi, de 11 h à 17 h|Changer les deux heures de J6|
|Couleur des lipides|Noisette : la lavande est au soir, l'orange aux boutons|Un autre pastel, dans `kit.mjs`|
|Version low FODMAP d'une recette (R17)|Oui, à part et signalée|Ne garder que R16 : douze recettes|
|« Coller un lien » (R13)|Oui : le seul moyen d'avoir une recette de Marmiton|Le retirer, avec I22|
|Emballage scanné|Décomposé dès que c'est fiable, l'étiquette à un geste|L'inverse : tel quel, et « Décomposer » dans « ⋯ »|
|Icône de l'appli|Inchangée|La redessiner en pastel|
|Clé de test de TheMealDB|Oui : usage personnel, hors magasin d'applis|Leur clé de soutien|
|Images des maquettes|Dans le dépôt, sauf celles qui montrent des photos de TheMealDB : il est public|Les y remettre avec leur accord|

### Règles retirées

Le 25 décembre 2026, à la demande de l'utilisateur. Leur numéro ne resert pas.

|Règle|Ce qu'elle disait|
|---|---|
|C20|Le sport compris ou non dans la cible : il l'est toujours. L'appli n'a jamais été en ligne avec ce réglage : aucun jour passé n'en dépend|
|J29, S5|La série de jours, sur l'accueil et dans Progrès|
|S6, S7|Les séances de sport notées, et leur place dans le budget|
|S9|L'eau|
|S11|Les 24 jalons|
|S12|Les photos de progression|

La V2 n'en retire aucune.

## 19. Prompt de lancement

Celui qui a lancé la V2 ; ses numéros de partie sont ceux de `v2/PRD v2 evolutions.md`. À coller dans Claude Code, ouvert à la racine du projet.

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

## 20. Sources

Pages lues les 24 et 25 décembre 2026.

- Cal AI, observé de l'extérieur : https://screensdesign.com/showcase/cal-ai-calorie-tracker, https://screensdesign.com/apps/cal-ai-calorie-tracker/, https://feastgood.com/cal-ai-review/, https://apps.apple.com/us/app/cal-ai-calorie-tracker/id6480417616, https://justuseapp.com/en/app/6480417616/cal-ai-calorie-tracking/reviews ; disposition d'un clone : https://www.vibecodeapp.com/templates/cal-ai
- Ciqual 2025, Anses : https://zenodo.org/records/17550133
- Open Food Facts : https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/ et types officiels, https://www.npmjs.com/package/@openfoodfacts/openfoodfacts-nodejs
- PWA sur iPhone, extraits lus : accès à la caméra redemandé à chaque lancement, https://bugs.webkit.org/show_bug.cgi?id=327237 ; stockage et installation, https://progressivewebapps.com/platforms/ios-safari/ et https://synthetixis.com/writing/pwa-ios-2026
- Exports d'Open Food Facts : https://world.openfoodfacts.org/data ; Parquet : https://huggingface.co/datasets/openfoodfacts/product-database
- Bibliothèques web : fiches npm de `@sqlite.org/sqlite-wasm`, `zxing-wasm` et `vite-plugin-pwa`
- Whoop, dont l'API demande un secret gardé par un serveur : https://developer.whoop.com/docs/developing/oauth
- Claude : https://platform.claude.com/docs/en/about-claude/pricing, https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api (la facturation n'est pas ouverte aux comptes individuels), https://platform.claude.com/docs/en/manage-claude/api-and-data-retention, https://github.com/anthropics/skills
- Précision des photos de repas : https://arxiv.org/pdf/2610.26538
- Activités : https://pacompendium.com/wp-content/uploads/2024/01/2024-adult-compendium_1_2024.pdf
- Repères : fibres, Anses 2016, https://www.anses.fr/fr/system/files/NUT2012SA0103Ra-1.pdf ; sucres, hors lactose, Anses 2016, https://www.anses.fr/fr/content/sucres-dans-lalimentation ; sel, OMS, https://www.who.int/fr/news-room/fact-sheets/detail/salt-reduction
- Page KCalculator V1 de l'utilisateur : `reference/kcalculator-v1.html`

Pour la V2, pages et données lues le 25 décembre 2026 :

- Références visuelles de l'utilisateur, sur Dribbble : jauge https://dribbble.com/shots/28009567 ; photos https://dribbble.com/shots/27591489 ; frigo https://dribbble.com/shots/27010637 ; recettes et catégories https://dribbble.com/shots/27550673 ; couleurs https://dribbble.com/shots/26898732. Ni marque, ni texte, ni dessin n'en est repris.
- TheMealDB : https://www.themealdb.com/api.php et https://www.themealdb.com/terms_of_use.php
- Open Food Facts : https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/ ; groupes d'aliments, https://static.openfoodfacts.org/data/taxonomies/food_groups.json
- Saisons, Ademe : https://impactco2.fr/doc/api
- Repères : PNNS 5, 2026-2030, https://www.reseau-national-nutrition-sante.fr/UserFiles/File/s-informer/politique-sante-publique/programme-national-nutrition-sante-5-2026-2030.pdf ; recommandations pour les professionnels, dont « 3 portions de légumes et 2 fruits », https://www.mangerbouger.fr/content/show/1597/file/L%E2%80%99essentiel%20des%20recommandations%20alimentaires.pdf ; portions, HCSP 2017, https://www.hcsp.fr/Explore.cgi/Telecharger?NomFichier=hcspa20170216_reperesalimentairesactua2017.pdf
- Allaitement : FAO, OMS et UNU, 2004, https://www.fao.org/4/Y5686E/y5686e0b.htm, tableaux 7.1 et 7.2 ; 500 kcal par jour, Anses, https://www.anses.fr/fr/system/files/NUT2017SA0141.pdf, et Efsa, 2013, https://www.efsa.europa.eu/en/efsajournal/pub/3005
- MEDAS, les 14 critères méditerranéens : https://doi.org/10.1371/journal.pone.0043134
- Styles : groupes d'EPIC-Oxford, https://doi.org/10.3390/nu11040824. Flexitarien et carné n'ont pas de définition officielle : les seuils de S21 sont les nôtres
- Densité énergétique : https://doi.org/10.3390/nu13020682
- « Riche en protéines », « source de fibres » : règlement CE 1924/2006, https://eur-lex.europa.eu/legal-content/FR/TXT/HTML/?uri=CELEX:02006R1924-20141213. Il vise les emballages ; ici, il sert de convention
- Low FODMAP : pages publiques de Monash University, https://www.monashfodmap.com/about-fodmap-and-ibs/high-and-low-fodmap-foods/ et https://www.monashfodmap.com/blog/cooking-with-onion-and-garlic-myths-and/ ; Cambridge University Hospitals, https://www.cuh.nhs.uk/patient-information/low-fodmap-diet-reducing-fermentable-carbohydrates-in-your-diet/ ; Gloucestershire Hospitals, https://www.gloshospitals.nhs.uk/documents/17364/Low_FODMAP_dietsheet_for_website_Feb2023_update.pdf ; Revue du Praticien, https://www.larevuedupraticien.fr/outil/regime-pauvre-en-fodmap-liste-non-exhaustive
- Claude : lecture d'une page, https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool ; réponses en JSON, https://platform.claude.com/docs/en/build-with-claude/structured-outputs ; cadres sur une image, https://platform.claude.com/docs/en/build-with-claude/vision-coordinates
- Manrope : https://fonts.google.com/specimen/Manrope
