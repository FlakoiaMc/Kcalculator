# KCalculator

PWA de suivi calorique en français, pour un seul utilisateur, sur iPhone.

**La spec est le PRD de plus haut numéro dans `doc/specs/`**, aujourd'hui `PRD v2.md` : elle décrit l'appli telle qu'elle est. Lis-la en entier avant de coder ; un agent de chantier n'en lit que les parties de sa mission. `PROGRESS.md` dit où on en est : lis-le au début d'une session et reprends là.

## La spec reste à jour

- Une demande qui change l'appli change le PRD dans le même commit : règle, écran, texte, geste, recette finale. Une session ne se termine pas sur un PRD en retard.
- Chaque comportement a sa règle numérotée (J5, A8, C13…), et chaque règle au moins un essai qui la cite : `npm run regles`.
- Une règle retirée va dans « Règles retirées » (partie 18), avec sa date. Son numéro ne resert pas.
- Retirer une fonction, c'est retirer son code, ses styles, ses textes et ses essais. Le schéma de la base, lui, ne perd rien : une vieille sauvegarde s'importe toujours.

## Avec l'utilisateur

- En français, en le tutoyant, phrases courtes. Un message dicté se comprend parfois mal : redis en quelques lignes ce que tu as compris, puis avance sans attendre.
- Enchaîne jusqu'au bout. Décide les détails et dis-les. Une question seulement quand la réponse lui appartient : mise en ligne, compte, clé, paiement, effacement de ses données.
- Montre le plan avec l'état de chaque étape. Envoie les captures des écrans qui changent.
- Ce qui demande un compte, un mot de passe, une clé ou un paiement : l'utilisateur le fait. Ne lui demande jamais ses identifiants.
- Dis ce qui n'est pas vérifié, surtout sur un vrai iPhone et avec une vraie clé Claude.

## Implémenter une spec (V2, V3, gros changement)

Demander d'implémenter une spec vaut demande d'un workflow multi-agents : ne le fais pas confirmer. La session devient l'orchestrateur : elle découpe, pose les fondations, lance, regarde, tranche et enregistre. Un agent lancé par un chantier n'orchestre rien : il fait sa mission.

1. **Comprendre** Lis `PROGRESS.md`, le PRD et la nouvelle spec en entier. À la fin, un seul PRD décrit l'appli : il prend le numéro suivant, garde tout ce que la nouvelle spec ne contredit pas, et donne à chaque nouveauté sa règle et son étape.
2. **Découper** en lots dont les fichiers ne se croisent pas. Montre le plan, avec l'état de chaque étape, et tiens-le à jour.
3. **Fonder** Sur une branche, écris toi-même ce que plusieurs lots partagent : types, migration, composants communs, et l'essai du parcours entier, rouge, qui leur sert de contrat.
4. **Construire** Lance l'outil Workflow avec `scriptPath` sur `.claude/workflows/chantier.js`, dont l'en-tête dit les `args` : un auteur par lot, tous en parallèle, puis un assembleur. Pendant ce temps, avance sur ce qui ne dépend pas d'eux.
5. **Regarder** toi-même chaque écran changé, plein et vide, face à sa maquette, et avec les vraies données : seize recettes inventées cachent ce que 730 vraies montrent.
6. **Éprouver** une fois, à la fin : deux testeurs neufs au plus. Ils partent de la spec, sans lire le code, et prouvent chaque défaut par un essai rouge. Un second chantier corrige, sans nouveau tour de testeurs.
7. **Enregistrer** `npm run verif` au vert, le PRD et `PROGRESS.md` dans le même commit, puis `main`. Envoyer `main` met l'appli à jour sur l'iPhone de l'utilisateur : n'envoie que du vérifié.

Un écran, une règle, un défaut : pas d'agents. Un essai rouge, le code, `npm run essai`, puis `npm run verif`.

### La juste mesure

Ni sur-ingénierie, ni sous-qualité. Jamais de code sans essai, jamais d'essai rouge ignoré ; mais chaque chose se vérifie une fois, au bon moment.

|Quand|Quoi|Avec|
|---|---|---|
|À chaque pas|Une règle, un essai vu rouge, le code le plus simple, l'essai vert|`npm run essai -- <port> <motif>`|
|Un écran change|390 et 320 px, texte à 200 %, contrastes, noms pour VoiceOver|`checkScreen` dans l'essai, puis `npm run planche`|
|Fin d'un chantier|La spec contre l'appli|Deux testeurs neufs, une passe|
|Avant `main`|Tout|`npm run verif`, en arrière-plan|

- Ce qu'un script peut vérifier, un script le vérifie. Un agent sert à ce qui demande du jugement.
- Ni relecture à chaque étape, ni suite entière par agent, ni mesure sans question à trancher.
- Un blocage après trois tentatives : repli de la partie 18, note dans `PROGRESS.md`, suite.

### Améliorer la boucle

À la fin de chaque chantier, et dès qu'une friction revient, l'orchestrateur prend cinq minutes :

- **Qu'est-ce qui casse souvent ?** `npm run verif` rejoue au calme ce qui casse et se souvient des essais instables. Vu deux fois, c'est un défaut de l'appli ou de l'essai : trouve la cause, ne relance pas jusqu'au vert.
- **Qu'est-ce qu'on refait à la main ?** À la troisième fois, écris un script court dans `scripts/`, avec son essai et sa ligne dans « Commandes ». Vu une seule fois : rien.
- **Qu'est-ce qui ne sert plus ?** Un outil, une règle ou une étape sans usage s'enlève.

Chaque friction traitée tient en une ligne dans `PROGRESS.md`, « Frictions ».

## Règles qui ne bougent pas

1. L'IA donne des aliments et des grammes, jamais des calories. Seule exception : une étiquette recopiée.
2. Le calcul est local, en fonctions pures dans `src/core/`, testées avant d'être utilisées.
3. Une valeur inconnue est NULL et s'affiche « ? », jamais zéro.
4. Aucun total n'est stocké. Un jour passé ne change que si l'utilisateur le modifie.
5. SQLite est la seule source de vérité ; `zustand` ne garde que l'état d'écran.
6. Tout écran marche sans réseau, ou dit ce qui manque.
7. La clé Claude ne va ni dans le code, ni dans la base, ni dans l'export, ni dans le dépôt.
8. Une photo et une étiquette passent par Claude ; un code-barres, par Open Food Facts ; une phrase, par Claude ou par l'appli, au choix.

## Visuel

L'accueil est le modèle : partie 6 du PRD et `doc/plans/visuel.md`. Cartes, nombre clé énorme, anneaux à pictogrammes. Un seul orange par écran. Jamais de rouge, jamais de jugement.

## Conventions

- Code et tables en anglais, écrans en français. Vocabulaire : partie 4.
- Cite le numéro de règle (J5, A8, C13…) dans le nom des essais et des commits.
- Pas de nouvelle bibliothèque hors du tableau de la partie 15.
- `doc/specs/reference/` est en lecture seule. Un changement de schéma passe par une migration : `src/db/migrate.ts`.
- Commentaires en français, courts, seulement pour dire pourquoi.
- Le dépôt est public : ni clé, ni repas, ni nom, ni chemin personnel. `scripts/depot.test.ts` y veille.

## Commandes

- `npm run dev` : appli sur le PC
- `npm run verif` : tout, sur une copie du projet : types, tests, construction, règles, essais de navigateur. Rejoue au calme ce qui casse. Dix minutes
- `npm run essai -- <port> <motif>` : types, tests, construction et les seuls essais voulus. `--rejouer` sans reconstruire, `--webkit` dans le moteur d'iOS, `-g J35` un seul essai, `--seul src/ui/entry` mes seuls fichiers, dans une copie du dernier enregistrement
- `npm run planche -- <motif>` : captures assemblées, à regarder
- `npm run regles` : compare le PRD et les essais, dans les deux sens
- `npm run ciqual` : refait `public/ciqual.sqlite`
- `npm run pack` : refait `public/produits_fr.sqlite`
- `npm run recettes` : contrôle `data/` sur la bibliothèque de TheMealDB et refait `public/recettes.json`. Un lot : `-- ingredients 3`, `-- recettes 5`. Mode d'emploi : `data/LISEZMOI.md`
- `npm run maquettes -- <motif>` : l'appli face à ses maquettes, côte à côte dans `.captures/maquettes/ecarts/`
