# Recette finale (en cours)

Commencée le 24 décembre 2026 sur l'appli complète, arrêtée le soir même à la demande de l'utilisateur. Trois testeurs sur cinq ont rendu leur
rapport ; les deux autres (premier lancement et nouveautés ; données et écrans) ont laissé leurs essais rouges, relevés plus bas.

**Verdict** : aucun chiffre refait à la main n'est faux (21 300 contrôles au hasard en plus), et par la disposition l'appli tient la comparaison avec
Cal AI. Restent une perte de photos après un import, quelques données écrites à tort, et ce qui fait encore pauvre : le premier jour, le mouvement,
des restes de formulaire.

## Reprendre ici

1. Corriger les six lots ci-dessous. Leurs fichiers ne se croisent pas : six auteurs peuvent travailler ensemble. L'essai rouge existe souvent déjà.
2. Puis le lot 7, qui touche à tout, seul.
3. `npm run verif` en entier, captures regardées, `PROGRESS.md`, puis fusion de la branche `recette-finale` dans `main`.
4. Bilan à l'utilisateur, et sa réponse sur la mise en ligne : dépôt public `kcalculator`, GitHub Pages par « GitHub Actions ». Rien ne part sans son oui.

Voir les essais rouges : `npm run essai -- 4300 recette-` (`recette-ecrans` se joue dans WebKit).

## Déjà corrigé sur cette branche

- Le + est sur chaque onglet ; hors de l'accueil, il note aujourd'hui (J6).
- Un jalon atteint se voit sur l'accueil, ce jour-là seulement, sans rien à fermer.
- Les dessins des aliments : 33 fiches Ciqual sans dessin au lieu de 710, et les faux corrigés (pâté, pâte à tartiner, « cuit à l'eau », pain au chocolat…).
- Un produit hors ligne montre la quantité et les calories que son + ajoute (A11) ; « 1 × part (15 g) » ne répète plus son poids (P4).
- Une séance de sport interrompue se retrouve (D4). Les propositions et le message de l'IA ne citent plus de calories (règle 1).
- Sur l'accueil, le bouton du sport et le champ de l'eau ont leur propre nom pour VoiceOver.

Types, 781 tests Node et construction passent, ainsi que les essais des écrans touchés. **La suite complète n'a pas été rejouée sur cette branche.**

## Lot 1. Données, file d'analyse, photos

`src/db/backup.ts`, `src/ui/backup.ts`, `src/ai/queue.ts`, `src/ui/resume.ts`, `src/ui/drafts.ts`, `src/ui/nav.ts`, `src/ui/photo/`, `src/ui/body/`, `BodyPhotosScreen`

- **Bloquant, D7 D9 D12** Base disparue, puis sauvegarde importée : les photos de progression encore sur l'iPhone sont effacées. `replaceAll` jette la liste
  du fichier et garde celle de la base, vide ici ; le ménage supprime tout. N'effacer la liste du fichier que si la base en place a la sienne.
- **Important, I12 J15** « Annuler » une suppression pendant un appel, sur un réseau mort : Claude est rappelé sans pause (8 appels en 20 s). `freeAnalyses`
  réveille la file pour la sonder. Exporter de `queue.ts` la fin du passage en cours, l'attendre une fois ; l'erreur `FREED` et la boucle disparaissent.
- **Important, D4 J5** Une correction interrompue puis laissée rouvre l'entrée à chaque lancement, et le repas suivant rejoint celui d'avant.
- **Mineur, D4** Une recette à la portion en cours de saisie ne se retrouve pas.
- **Important** « Date » d'une photo de progression, touchée deux fois, déplace la photo. Une date à venir est acceptée.
- **Mineur** Le poids écrit sous une photo peut venir d'une pesée d'un autre jour sans que rien ne le dise.
- **Important** Photo d'un repas disparue ou abîmée : la carte et l'entrée montrent une image cassée au lieu des aliments.
- **Mineur, D12** Les adresses des photos ne sont jamais libérées. En garder trente, libérer les autres quand elles ne s'affichent plus ; vignettes en
  `loading="lazy"` ; `usePhoto` dit si l'image manque, ce qui supprime `useLost`.

## Lot 2. Cibles, estimation, réglages

`src/ui/estimate/`, `src/ui/targets/`, `src/ui/setups/`, `src/ui/settings/`, `EstimateScreen`, `TargetsScreen`, `SetupsScreen`, `Settings`, `src/db/setups.ts`,
`src/db/body.ts`, `src/ui/home/Proposal.tsx`

- **Important, C10 C22** Un poids essayé puis laissé par « Fermer » passe devant la vraie pesée du jour, et « Utiliser » la remplace. Oublier le poids gardé
  dès qu'une pesée est enregistrée.
- **Important, C18 C22** « Voir », sous « Ton poids a changé », ouvre la dernière saisie fermée, même d'un autre objectif : « Sèche » devient une prise de
  muscle. Ouvrir depuis « Voir » et « Refaire l'estimation » en partant du setup actif.
- **Important, C10 S1** « Utiliser » et « Ajuster » écrivent une pesée du jour que personne n'a tapée. Ne peser que si le poids a été tapé.
- **Important, règle 5** Minuit passe, appli ouverte : l'estimation et le report écrivent sur la veille. Écrire avec `dayOf(new Date())`, comme Cibles.
- **Mineur, C3** Une cible hors bornes s'enregistre ramenée à la borne, sans le dire. La refuser avec sa phrase, comme pour un aliment (A12).
- **Mineur, C16** Une journée de plus de 24 h doit griser aussi « Ajuster ».
- **Mineur, S6** Une séance d'avant la première pesée ne se calcule pas : prendre la première pesée qui suit (`bmrOn`).
- **Mineur, C4** Cibles ouverte depuis un jour passé : dire « Vaut dès aujourd'hui ; les jours passés gardent leur cible. »
- **Mineur, D9** « Stockage » et le README disent d'exporter avant de supprimer l'icône, sans dire que les photos n'y sont pas.
- **Visuel** Compteurs de l'estimation non alignés (`Stepper .compact` : largeur fixe ; les libellés, eux, viennent de la référence et restent). L'empreinte de Ciqual
  va dans Sources, en petit : à 320 px et 200 % elle sort de son cadre. Une seule rangée vers l'estimation dans Réglages, une seule icône pour elle partout.

## Lot 3. Progrès

`src/ui/progress/`, `src/ui/badges/`, `Progress`, `WeightsScreen`, `src/core/trends.ts`, `src/core/progress.ts`, `src/db/progress.ts`, `src/db/badges.ts`

- **Important, règle 3** « Calories par jour » : les macros d'un jour en attente ou inconnu disent « 0 g » au lieu de « ? » ou « au moins ». Compter les repas en attente
  parmi les inconnues (`macroIn` d'`EatenChart`), dans `words.ts`, avec son test.
- **Mineur, S2** « 7 jours » compare à une pesée vieille de treize. Tolérance : 3 jours pour 7, 7 pour 30, 15 pour 90.
- **Mineur, S3 S4** Une barre d'une semaine compare la moyenne des jours complets au budget moyen des sept. Mêmes jours des deux côtés ; de même pour les macros.
- **Mineur** Jalons lents sur deux ans, report allumé (0,7 s) : lire budgets et jours en une fois dans `inBudget`, sans tranches.
- **Visuel, important** Courbe de poids lissée (cubique monotone), aplat en dégradé, filets en pointillés, un seul point. « Peser » : un nombre géant au milieu
  d'une carte, − et + de 0,1 kg, boutons dedans.
- **Visuel** Carte Poids sans poids visé : barre vide et lien sur une ligne. Sur 7 jours, la lettre de chaque jour sous sa barre.

## Lot 4. Accueil et composants communs

`src/ui/home/` sauf `Proposal`, `Home`, `src/ui/kit/`, `src/ui/theme.css`

- **Important, S7** La même séance vaut 425 kcal sur une page et 340 dans la liste. Rangée : les calories brûlées, et « +340 au budget » en détail ; page 3 : la même
  phrase en légende quand le sport s'ajoute.
- **Important** Les anneaux ne se remplissent jamais à l'ouverture ni au premier repas : l'arc naît déjà plein. Une animation à sa création (`Gauge.module.css`).
- **Important** Accueil vide : une carte pleine avec les dessins, « Rien noté. » et « Noter un repas », au lieu d'un cadre en pointillés.
- **Important** Réglages : l'icône « Report » est écrasée (`.medallion` : `flex: none`). En sombre, le choix actif de `Segments` paraît enfoncé (`--raised`).
- **Mineur** Ombres coupées sous le carrousel et le bandeau ; anneaux décalés quand une carte dit « au moins » ; carte Sport presque vide : y mettre les séances
  du jour ; unités des champs loin du bord (`.unit`).

## Lot 5. Ajouter, repas, scanner

`src/ui/add/`, `src/ui/entry/`, `src/ui/label/`, `src/ui/scan/`, `EntryScreen`, `PortionSheet`, `FoodScreen`, `LabelScreen`, `ScannerScreen`

- **Important, A11** L'état est écrit deux fois (« Riz blanc [cuit] », puis « cuit, sans sel ajouté »). Le retirer du nom affiché, pas du nom dit ; `StateTag` partout.
  Le ⋯ d'un résultat reste visible : la partie 6 veut chaque action dans un menu visible.
- **Mineur** `Segments` au lieu de `Choice` pour « Portions / Grammes servis » et « 100 g / 100 ml » ; `MacroIcons` dans la ligne ouverte d'un repas.
- **Mineur** Le compteur de portions, passé sous le nom, prend toute la largeur avec son mot. Sans caméra, le scanner garde son cadre et dit où la rendre.
- **Mineur** « Photothèque » est coupée en deux à 320 px et 200 % dans WebKit.

## Lot 6. Premier lancement et score

`src/ui/welcome/`, `WelcomeScreen`, `src/ui/score/`, `ScoreSheet`

- **Important** Un double toucher sur « Continuer » saute une question, et peut accepter le plan sans l'avoir montré.
- **Important** Le geste retour quitte tout le parcours et perd les réponses : il doit revenir d'une question.
- **Important, C10** « Passer » perd le poids, alors que l'écran promet « Ce poids devient ta pesée du jour ». Le peser ; garder aussi le poids visé.
- **Important, C16** Homme, 160 kg, Sèche : le plan proposé ne se prend pas, protéines trop hautes.
- **Visuel, important** « Bienvenue » ne montre rien de l'appli : y mettre une démonstration faite avec le kit. Feuille du score : une icône et une couleur par
  nutriment, le barème replié.

## Lot 7. Ménage, une fois les autres finis

- En double : part des macros à 4, 4 et 9 kcal (`core/shares.ts`, `core/trends.ts`, `ui/targets/shares.ts`), listes fibres, sucres et sel, pictogrammes de champ, écarts
  signés, `DOUBLE_TAP`, lettres des jours, type `Weighing`.
- Mort : `home/Water.tsx`, `Journal.module.css`, `Summary.module.css`, `macroText`, `averageText` ; `Ring`, `BigNumber`, `MacroBar`, `MacroRow`, `StatusDot` ne servent plus
  qu'à la galerie.
- Périmé : « huit questions » dans `PROGRESS.md` (il y en a sept), trois lignes d'`etapes.md` remplacées par `visuel.md`, commentaires de `Stats.tsx` et `core/progress.ts`.
- Titres de cartes et noms de rangées : même taille et même graisse d'un écran à l'autre.

## À revoir au calme

Dans WebKit, l'essai « au clavier : le focus entre dans chaque feuille » a fait tomber la page, et celui des noms en double signale les trois boutons d'eau : défaut ou essai à
corriger, non tranché. Rien n'a été vu sur un vrai iPhone, ni avec une vraie clé Claude.
