# Direction visuelle

Demande de l'utilisateur, le 24 décembre 2026 : des écrans plus visuels, à la manière des meilleures applis du genre, Cal AI en tête. L'appli s'en
inspire pour la disposition et pour les fonctions. Ni logo, ni texte, ni dessin de Cal AI n'est repris.

**Le modèle, c'est l'accueil** : `src/ui/screens/Home.tsx`, `src/ui/home/`, captures `.captures/planche-visuel-1.png` (`npm run planche -- visuel`).
Tout écran doit sembler venir de la même appli.

La partie 6 du PRD v1 en donne l'essentiel ; ce document en est le mode d'emploi pour le code.

Ne changent pas : les dix règles de la partie 3, le nombre de gestes, aucun rouge, 44 px sous le doigt, 320 px et 200 % de texte, clair et sombre.
Un mot ne juge jamais : on dit ce qui est, pas ce qu'il faudrait être.

## Langage

- **Fond** : `--glow` puis `--bg`, déjà posé par `Page` et `Screen`. **Cartes** : `Panel`, `Card`, `List` : coins de 24 (`--radius`), ombre `--shadow`, 10 px entre
  deux cartes d'un groupe, 20 px entre deux groupes (`Screen` s'en charge).
- **Un nombre clé est énorme** : 1,625 à 3,5 rem, graisse 800, interlettrage −0,03 em ; son nom dessous, 0,875 rem, `--text-2`. Une phrase n'est jamais
  l'information principale.
- **Un seul orange par écran** : l'action principale. L'action d'une carte vide est noire, blanche en sombre ; le + reste orange. Calories en noir ou blanc (`tone="text"`), flamme (`flame`). Protéines `protein` (pilon, orange), glucides `carbs`
  (épi, vert), lipides `fat` (avocat, jaune), fibres `fiber`, sucres `sugars`, sel `salt`.
- **Kit** : `Hero` (calories et anneau), `StatRow` et `StatCard` (nombre, nom, anneau), `Gauge` (l'anneau seul), `Pages` (carrousel à points), `Segments` (deux à quatre choix
  courts), `Medallion` et la prop `icon` de `Row` (icône dans un rond), `MacroIcons` (trois pictogrammes et leurs grammes), `MealPicture` et `usePhoto`
  (`src/ui/photo/`) : photo du repas, sinon ses aliments en émojis (`src/core/emoji.ts`). Une rangée de réglage ou d'action a son icône.
- Un pictogramme dont le sens est écrit à côté porte `data-decor` sur son parent : le contrôle de contraste l'ignore.
- **Mouvement** : un anneau se remplit à sa création, en une seconde, les trois macros l'une après l'autre ; une carte s'enfonce au toucher ; rien d'autre, et rien si le
  mouvement est réduit.
- **Vide** : la carte est là, avec son action ; jamais une phrase seule au milieu de l'écran.
- **Titres** : dans une carte, 1,0625 rem, graisse 700 ; d'un groupe, hors carte, 1,125 rem, 700. Nom d'une rangée à image ou icône : 600.
- **Courbe** : trait lissé monotone, aplat en dégradé, filets en pointillés, un seul point : le dernier, plus celui qu'on touche.
- **Résultats de recherche** : des cartes à coins de 20, de la couleur du fond, à 8 px l'une de l'autre, sans filet ; le + au bord droit, le ⋯ gris juste avant.
- **Posé sur une piste** (`--fill`), comme le choix actif de `Segments` : `--raised`, plus clair que la piste en sombre.

## Essais

- `openApp(page, { now, seed: month })` et `plate(page)` de `e2e/decor.ts` donnent un mois de vie et une photo : regarde tes écrans pleins, pas seulement vides.
- Les essais existants de ton écran restent la preuve des règles : garde les noms lus par VoiceOver et les textes entre « » du PRD ; n'adapte un essai que si
  la disposition voulue ici l'impose, jamais pour cacher une perte de fonction.
