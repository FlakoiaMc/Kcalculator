# Les produits hors ligne

`public/produits_fr.sqlite` contient les 50 000 produits les plus scannés en France, écrits par `npm run pack`. Il pèse 7,4 Mo, pour 15 au plus.

Source : [Open Food Facts](https://fr.openfoodfacts.org), export CSV lu le 24 décembre 2026. Le moins connu des produits gardés a été scanné par 7 personnes.

## Licence

Open Food Facts publie sa base sous licence [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), et son contenu sous [DbCL](https://opendatacommons.org/licenses/dbcl/1-0/). Le pack en est une base dérivée : il se partage sous la même licence, en citant Open Food Facts. L'appli le fait dans Réglages, « Sources ».

## Contenu

- `product` : rang, code-barres, nom, première marque, base (100 g ou 100 ml), calories, protéines, glucides, lipides, fibres, sucres, sel, portion et contenu de l'emballage.
- `product_search` : les mots du nom et de la marque, sans accents ni pluriel, tels que les découpe la recherche de l'appli.
- `meta` : une version tirée du contenu, recopiée avec le nombre de produits dans `src/db/pack-version.ts`.

Une valeur absente reste inconnue : l'appli affiche « ? ». Il manque les fibres à 7 748 produits, le sel à 797, les sucres à 273. Les nombres sont arrondis au centième.

## Filtre

Sur 1 310 268 produits vendus en France, l'import écarte dans cet ordre :

|Motif|Produits|
|---|---|
|Sans nom, sans calories ou sans l'une des trois macros|401 168|
|Nom sans aucune lettre latine : ni lisible, ni cherchable au clavier|1 158|
|Code propre au magasin, ou qui n'est pas un code-barres|87 157|
|Valeurs incohérentes, d'après le contrôle de `src/core/quality.ts`|114 183|

Deux codes qui ne diffèrent que par leurs zéros de tête font un seul produit, le plus scanné. À égalité de scans, l'ordre des codes décide : le même export donne le même fichier, octet pour octet.

## À savoir

- **Noms étrangers** : l'export « en. » donne le nom anglais quand il existe, sinon celui de la langue principale. Environ un nom sur dix n'est pas en français : « Sliced Brioche » pour « Brioche Tranchée Bio 400g ». Ils restent, car leur code-barres sert quand même. L'export « fr. », publié le même jour (1,4 Go), donnerait les noms français ; il n'a pas été essayé.
- **100 g ou 100 ml** : l'export ne le dit pas. L'import le déduit de l'unité du contenu, sinon de celle de la portion, sinon de la catégorie : une boisson se compte en ml, sauf une préparation sèche comme le café ou le cacao. À défaut, 100 g. 6 724 produits sont en ml.
- **Portion et contenu** : gardés seulement dans l'unité de la base, entre 1 et 5 000. 25 396 produits ont une portion, 43 753 un contenu.
- **Alcool** : il compte dans le contrôle, mais le pack ne le garde pas. Refait sur les sept valeurs, le contrôle accuserait à tort 52 produits, surtout des bières et des spiritueux.

## Le refaire

`npm run pack` lit `.cache/off/en.openfoodfacts.org.products.csv.gz`, ou télécharge ces 1,5 Go s'il n'y est pas. Pour des données plus récentes, retire d'abord ce fichier. Il faut environ deux minutes, hors téléchargement.

`npm run pack -- <fichier>` lit un autre export compressé, par exemple `fr.openfoodfacts.org.products.csv.gz`.

Une colonne disparue, un fichier coupé ou aucun produit retenu : le script s'arrête et n'écrit rien. Les tests de `scripts/pack/` contrôlent ensuite le fichier livré.
