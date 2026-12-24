# KCalculator

PWA de suivi calorique en français, pour un seul utilisateur, sur iPhone. Tout est dans `PRD.md` : lis-le en entier avant de coder.

## Méthode

- Construis les huit étapes de la partie 17 d'une traite, dans l'ordre, sans attendre l'utilisateur.
- Après chaque étape : `npm run verif`, captures d'écran regardées, commit, `PROGRESS.md` à jour.
- Au début d'une session, lis `PROGRESS.md` s'il existe et reprends là.
- Un blocage après trois tentatives : repli de la partie 18, note dans `PROGRESS.md`, étape suivante.
- Ce qui demande un compte, un mot de passe, une clé ou un paiement : l'utilisateur le fait.

## Règles qui ne bougent pas

1. L'IA donne des aliments et des grammes, jamais des calories. Seule exception : une étiquette recopiée.
2. Le calcul est local, en fonctions pures dans `src/core/`, testées avant d'être utilisées.
3. Une valeur inconnue est NULL et s'affiche « ? », jamais zéro.
4. Aucun total n'est stocké. Un jour passé ne change que si l'utilisateur le modifie.
5. SQLite est la seule source de vérité ; `zustand` ne garde que l'état d'écran.
6. Tout écran marche sans réseau, ou dit ce qui manque.
7. La clé Claude ne va ni dans le code, ni dans la base, ni dans l'export, ni dans le dépôt.

## Conventions

- Code et tables en anglais, écrans en français. Vocabulaire : partie 4.
- Cite le numéro de règle (J5, A8, C13…) dans le nom des tests et des commits.
- Pas de nouvelle bibliothèque hors du tableau de la partie 15.
- `reference/` est en lecture seule.

## Commandes

- `npm run dev` : appli sur le PC
- `npm run verif` : types, tests, construction, essais Playwright
- `npm run ciqual` : refait `public/ciqual.sqlite`
- `npm run pack` : refait `public/produits_fr.sqlite`
