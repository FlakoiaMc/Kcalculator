# Direction visuelle (étape 9)

Demande de l'utilisateur, le 24 décembre 2026 : l'appli lui paraît « très très loin de Cal AI », par ses visuels et par ses fonctions. Elle s'en
rapproche donc par la disposition et par le contenu. Ni logo, ni texte, ni dessin de Cal AI n'est repris.

**Le modèle, c'est l'accueil** : `src/ui/screens/Home.tsx`, `src/ui/home/`, captures `.captures/planche-visuel-1.png` (`npm run planche -- visuel`).
Tout écran doit sembler venir de la même appli.

## Ce qui change dans le PRD

| Règle | Avant | Maintenant |
|---|---|---|
| Partie 5 | Ni visuels de Cal AI, ni score, badges, photos de progression, questionnaire | On s'inspire de la disposition. Score, jalons et photos : calculés et gardés sur l'iPhone. Parcours d'accueil : court, et il se passe |
| Partie 6 | Macros sur des barres et des points | Sur des anneaux, des barres, des points et des pictogrammes ; jamais sur du texte |
| J23 | Fibres, sucres et sel sous les macros | Deuxième page de l'accueil, face à un repère d'adulte (`src/core/guides.ts`) |
| J24 | Un point par jour | Un anneau autour du jour, mêmes seuils, mêmes couleurs |
| S5 | Sans badge | Pastille de série sur l'accueil, carte de série et jalons dans Progrès |

Ne changent pas : les dix règles de la partie 3, le nombre de gestes, aucun rouge, 44 px sous le doigt, 320 px et 200 % de texte, clair et sombre.
Un mot ne juge jamais : on dit ce qui est, pas ce qu'il faudrait être.

## Langage

- **Fond** : `--glow` puis `--bg`, déjà posé par `Page` et `Screen`. **Cartes** : `Panel`, `Card`, `List` : coins de 24 (`--radius`), ombre `--shadow`, 10 px entre
  deux cartes d'un groupe, 20 px entre deux groupes (`Screen` s'en charge).
- **Un nombre clé est énorme** : 1,625 à 3,5 rem, graisse 800, interlettrage −0,03 em ; son nom dessous, 0,875 rem, `--text-2`. Une phrase n'est jamais
  l'information principale.
- **Un seul orange par écran** : l'action principale. Calories en noir ou blanc (`tone="text"`), flamme (`flame`). Protéines `protein` (pilon, orange), glucides `carbs`
  (épi, vert), lipides `fat` (avocat, jaune), fibres `fiber`, sucres `sugars`, sel `salt`, eau `drop`, sport `dumbbell`.
- **Kit** : `Hero` (calories et anneau), `StatRow` et `StatCard` (nombre, nom, anneau), `Gauge` (l'anneau seul), `Pages` (carrousel à points), `Segments` (deux à quatre choix
  courts), `Medallion` et la prop `icon` de `Row` (icône dans un rond), `MacroIcons` (trois pictogrammes et leurs grammes), `MealPicture` et `usePhoto`
  (`src/ui/photo/`) : photo du repas, sinon ses aliments en émojis (`src/core/emoji.ts`). Une rangée de réglage ou d'action a son icône.
- Un pictogramme dont le sens est écrit à côté porte `data-decor` sur son parent : le contrôle de contraste l'ignore.
- **Mouvement** : un anneau se remplit, une carte s'enfonce au toucher ; rien d'autre, et rien si le mouvement est réduit.
- **Vide** : la carte est là, avec son action ; jamais une phrase seule au milieu de l'écran.

## Essais

- `openApp(page, { now, seed: month })` et `plate(page)` de `e2e/decor.ts` donnent un mois de vie et une photo : regarde tes écrans pleins, pas seulement vides.
- Les essais existants de ton écran restent la preuve des règles : garde les noms lus par VoiceOver et les textes entre « » du PRD ; n'adapte un essai que si
  la disposition voulue ici l'impose, jamais pour cacher une perte de fonction.
