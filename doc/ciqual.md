# La base d'aliments

`public/ciqual.sqlite` contient la table Ciqual 2025 de l'Anses, écrite par `npm run ciqual`.

Source : Anses. 2025. Ciqual French food composition table 2025. doi:10.5281/zenodo.17550133, licence CC BY 4.0.

## Contenu

- 3 484 aliments : code, nom, groupe, et sous-groupe pour les œufs, les tubercules et les légumineuses, dont la recherche a besoin.
- Pour 100 g : calories, protéines, glucides, lipides, fibres, sucres, sel.
- 50 mesures de ménage, sur 45 aliments.
- Une version tirée du contenu : la même source donne le même fichier et la même version. Elle est recopiée dans `src/db/ciqual-version.ts`.

Les noms sont ceux de l'Anses, à la lettre, coquilles comprises (« Ceriser » pour cerise).

L'import contrôle le MD5 des quatre fichiers, le nombre d'aliments et de constituants, le libellé de chaque constituant et la forme de chaque valeur. À la première surprise il s'arrête, montre ce qu'il a lu et n'écrit rien.

## Valeurs absentes

« traces » et « < 0,5 » valent 0. « - » veut dire inconnu : l'appli affiche « ? ».

|Calories|Protéines|Glucides|Lipides|Fibres|Sucres|Sel|
|---|---|---|---|---|---|---|
|143|29|70|20|70|223|190|

3 091 aliments ont leurs sept valeurs. Parmi les 143 sans calories, 65 sont des échantillons « prélevés à la Martinique ». Les autres sont surtout des aliments rares, mais aussi quelques aliments courants : poireau cuit, riz blanc précuit cuit, ricotta, fromage type feta, pomélo, fruits rouges, framboises et myrtilles surgelées, tomate séchée, câpres, vinaigre de cidre, sirop d'agave.

## Écarts d'énergie (A6)

Aucun. Les calories de l'Anses sont comparées à un calcul par les coefficients du règlement européen 1169/2011 ; l'écart toléré est de 20 kcal, ou de 15 % si c'est plus.

Deux précautions :

- Ciqual range les polyols (édulcorants) dans les glucides. L'import les en retire avant le calcul, sinon 11 aliments justes seraient signalés, comme les abricots secs et les chewing-gums sans sucres.
- La base ne garde ni l'alcool ni les polyols. Ce contrôle, refait dans l'appli sur les sept valeurs, accuserait à tort 45 aliments, dont 41 avec alcool. Il ne vaut donc que pour les produits et les étiquettes.

## Mesures (A5)

`unites.csv` laisse 17 mesures sans code. L'aliment retenu pour chacune est dans `PROGRESS.md`.

Les 50 poids ont été relus un par un : tous sont plausibles pour leur aliment. La tranche de pain de mie, 35 g, est celle d'un grand format.

Une mesure n'existe que sur son aliment. La cuillère d'huile est sur l'huile de colza, pas sur l'huile d'olive.

## Recherche

Les trois premiers résultats de douze recherches courantes sont dans `PROGRESS.md`.

À moins de trois réponses, la recherche tolère une faute : après « comté » vient « côte ».

L'ordre de tri est celui de `recherche.mjs`. Seules les listes de mots, en tête de `src/core/search.ts`, ont été réglées :

- **mots neutres**, qui ne changent pas l'aliment : « sans sel ajouté » après la virgule, « blanc » avant ;
- **formes à part**, qui reculent si on ne les demande pas : poudre, purée, feuille, cheval ;
- **forme courante**, qui passe devant : aliment moyen, nature, tout type, chair et peau crue ;
- **mots du quotidien** absents de la table : « lait de soja », « jambon blanc », « coca zéro », « nutella » ;
- **mots tapés seuls**, qui mettent un aliment en tête sans rien retirer : « farine » la farine de blé, « lasagnes » celles à la viande.

Un résultat surprenant se corrige là. Un produit ou un aliment personnel répond aussi à son propre nom.

Les tests fixent les 35 cas de référence, ces 12 recherches et 84 mots de tous les jours.

La recherche seule prend 1 ms sur un PC, 10 ms au pire. Les temps dans l'appli sont dans `PROGRESS.md`.
