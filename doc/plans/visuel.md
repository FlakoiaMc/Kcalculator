# Direction visuelle

Le mode d'emploi, pour le code, de la partie 6 du PRD. Le design de la V2 est validé : il se reprend tel quel, avec ses jetons et ses maquettes.

**Le modèle, c'est l'accueil** : `src/ui/screens/Home.tsx`, `src/ui/home/`. Tout écran doit sembler venir de la même appli.

Ne changent pas : les dix règles de la partie 3, le nombre de gestes, aucun rouge, 44 px sous le doigt, 320 px et 200 % de texte. Clair seulement (E1).
Un mot ne juge jamais : on dit ce qui est, pas ce qu'il faudrait être.

## Jetons

`src/ui/theme.css` les porte tous, à l'identique de `doc/specs/v2/maquettes/jetons.css`. Un composant n'écrit ni couleur, ni ombre, ni taille de texte à lui (E2) ;
`src/ui/theme.test.ts` refuse la première venue.

- **Texte** : `font: var(--t-body); letter-spacing: var(--t-body-tracking);`. Les deux vont ensemble. `--t-screen` titre d'un onglet, `--t-title` nom d'un plat ou titre
  d'une feuille, `--t-section` titre d'un groupe, `--t-strong` calories d'une carte et boutons, `--t-body` nom d'un aliment, `--t-quiet` heure, poids, détail, `--t-small`
  légende et étiquette, `--t-number` nombre d'une tuile, `--t-big` calories d'un repas ouvert. Le texte discret est en `--text-2`.
- **Fond** : `--bg` et sa lueur, déjà posés par `Page`, `Screen` et `Sheet`. **Cartes** : `Panel`, `Card`, `List` : blanches, `--radius-card`, `--shadow-card`. 10 px entre deux
  cartes d'un groupe, 20 entre deux groupes (`Screen` s'en charge).
- **Rayons** : feuille 34, section 30, carte 26, tuile 24, vignette 18 ; bouton, champ et pastille, ronds.
- **Mélanger** deux jetons se fait par `color-mix(in srgb, var(--card) 35%, transparent)`.

## Une couleur, un sens (E3)

Matin beurre, midi ciel, soir lavande. Protéines rose, glucides sauge, lipides noisette. Repères et score, gris (`guide`). Chaque famille a quatre jetons : `-tile` le fond,
le nom seul pour ce qui est plein, `-text` un texte sur le fond, `-icon` un pictogramme sur du blanc.

- **L'orange** ne sert qu'aux boutons d'action : `Button tone="primary"`, un par écran, et le +. Il ne vit que dans `Button.module.css`.
- **La sauge** dit aussi « oui » et « atteint » : interrupteur allumé, coche. **L'encre** (`--text`) dit « choisi » : pastille cochée, jour choisi.
- **Ce qui reste** est vide et cerné : `--empty`, trait de 1,7 px `--empty-line`. **Ce qui dépasse** est hachuré, avec le mot « de trop » (E4) : `--over` en fond, `Hatch` dans un dessin.
- **Derrière une image**, un pastel ne veut rien dire : `pastelOf(id)`, `pastelStyle(pastel)`.
- `Tag tone="sage"` : une catégorie, un état court, sur son pastel. `toneClass('protein')` donne `--tile`, `--tone` et `--on-tone` à ce qu'il entoure.

## Kit

- **Un nombre clé est énorme**, son nom dessous, petit. Une phrase n'est jamais l'information principale.
- `Hero` (le grand nombre au centre de sa jauge à blocs), `StatRow` et `StatCard` (une macro, sa tuile et son anneau), `Gauge` (l'anneau seul), `BlockBand` et `Line` (la jauge
  et une macro, à plat), `Swatch` (le carré d'une légende), `Pages` (carrousel à points), `Segments` (deux à quatre choix courts), `Choice` (des pastilles), `Medallion` et la prop
  `icon` de `Row` (icône dans un rond), `MacroIcons` (trois pictogrammes et leurs grammes), `MealPicture` (photo d'un repas, sinon ses aliments en dessins).
- Boutons : `primary`, `secondary` (crème, sur une carte), `card` (blanc, sur le crème), `quiet` ; `wide` ; `small`, une pastille de 32 px à l'œil et 44 sous le doigt.
  `IconButton` : `plain`, `fill` (rond crème), `raised` (rond blanc, dans une piste ou une section), `top` (en tête d'un écran).
- `Screen` : « Retour », rond blanc, et le nom de l'écran à côté. `heading` : l'écran a son propre titre.
- Un pictogramme dont le sens est écrit à côté porte `data-decor` sur son parent : le contrôle de contraste l'ignore.
- **Mouvement** : un anneau se remplit à sa création, en une seconde, les trois macros l'une après l'autre ; une carte s'enfonce au toucher ; rien d'autre, et rien si le
  mouvement est réduit.
- **Vide** : la carte est là, avec son action ; jamais une phrase seule au milieu de l'écran.
- **Courbe** : trait lissé monotone, aplat en dégradé, filets en pointillés, un seul point : le dernier, plus celui qu'on touche.

## Essais

- `npm run maquettes -- <motif>` met l'appli dans la journée des maquettes (`e2e/maquette.ts`) et compare. Au-delà de 5 % d'écart, l'écran se corrige, ou la raison va dans `PROGRESS.md`.
- `openApp(page, { now, seed: month })` et `plate(page)` de `e2e/decor.ts` donnent un mois de vie et une photo : regarde tes écrans pleins, pas seulement vides.
- Les essais existants de ton écran restent la preuve des règles : garde les noms lus par VoiceOver et les textes entre « » du PRD ; n'adapte un essai que si une règle ou la
  disposition voulue ici l'impose, jamais pour cacher une perte de fonction.
