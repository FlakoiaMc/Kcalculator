# KCalculator

Suivi des calories et des macros, en français, pour iPhone. L'appli s'installe depuis Safari, marche sans réseau et sans compte. Les repas restent sur l'iPhone.

**L'appli : [https://flakoiamc.github.io/Kcalculator/](https://flakoiamc.github.io/Kcalculator/)**, à ouvrir dans Safari.

- **Noter** : chercher parmi 3 500 aliments et 50 000 produits sans réseau, scanner un code-barres, reprendre une recette, copier un repas ou la veille. Un plat dont la composition est connue entre avec ses aliments, et chacun se règle.
- **Décrire** un repas en une phrase, tapée ou dictée. L'iPhone la lit seul ; avec ta clé, Claude peut l'améliorer.
- **Analyser** une photo ou une étiquette avec Claude, si tu donnes ta propre clé. Une seconde lecture vérifie chaque photo. L'IA rend des aliments et des grammes ; l'iPhone calcule. Réglages montre ce que tu dépenses, jour par jour.
- **Cuisiner** : 730 recettes, avec leurs calories, leurs catégories et leur saison ; un filtre low FODMAP strict ; ce qui est faisable avec une photo du frigo ; un lien collé.
- **Suivre** : calories et macros restantes, fibres, sucres, sel, score du jour, moyennes, et ton poids ou ta masse grasse, notés à la main.
- **Comprendre** : le style de ta semaine, d'où viennent tes protéines, neuf repères et deux pistes.
- **Régler** ses cibles : estimation d'après le corps et l'activité, ou plusieurs setups à la main.

Une valeur inconnue s'affiche « ? », jamais zéro.

C'est une appli personnelle, faite pour un adulte en bonne santé. Ses calculs sont des estimations : ils ne remplacent pas un avis médical.

## Ce qui sort de l'iPhone

Rien, sauf un code-barres ou un nom cherché, envoyé à Open Food Facts ; des recettes et des images, demandées une fois à TheMealDB et à Open Food Facts, qui voient ainsi ce que l'écran affiche ; et, avec ta clé, ce que tu confies à Claude : une photo, une phrase, l'adresse ou les étapes d'une recette. La clé reste sur l'iPhone, hors des sauvegardes.

## Installer sur l'iPhone

1. Ouvre `https://flakoiamc.github.io/Kcalculator/` dans Safari, avec du réseau. La majuscule compte.
2. Touche Partager, puis « Sur l'écran d'accueil », puis « Ajouter ». Depuis iOS 26, Partager se range derrière « ••• » ; laisse « Ouvrir comme app web » activé.
3. Lance KCalculator depuis son icône.

## Sauvegarder et retrouver ses repas

**Supprimer l'icône efface les repas.** Seul un fichier exporté permet de les retrouver. Il ne contient pas les photos de repas.

- **Sauvegarder** : Réglages, « Exporter », puis range le fichier `kcalculator-AAAA-MM-JJ.db` hors de l'appli, dans Fichiers par exemple.
- **Retrouver** : Réglages, « Importer », puis choisis le fichier. Il remplace tout ce que contient l'appli, après confirmation.

**Si l'appli ne s'ouvre plus** parce que sa base est abîmée : supprime l'icône, réinstalle l'appli, puis importe ta dernière sauvegarde. Ce qui a été noté depuis cette sauvegarde est perdu.

## Développer

Il faut Node 22.18 ou plus récent. Pour commencer : `npm install`, puis `npx playwright install chromium webkit`.

La spec : [PRD v2](doc/specs/PRD%20v2.md), qui décrit l'appli telle qu'elle est. Les règles de travail : [CLAUDE.md](CLAUDE.md). Où on en est : [PROGRESS.md](PROGRESS.md).

|Commande|Effet|
|---|---|
|`npm run dev`|Ouvre l'appli sur le PC|
|`npm run essai -- 4210 accueil`|Types, tests, construction, et les seuls essais `e2e/accueil*`|
|`npm run verif`|Tout, sur une copie du projet : types, tests, construction, règles du PRD, essais dans le navigateur|
|`npm run ciqual`|Refait `public/ciqual.sqlite`|
|`npm run recettes`|Contrôle les tables de `data/` et refait `public/recettes.json` ([mode d'emploi](data/LISEZMOI.md))|
|`npm run pack`|Refait `public/produits_fr.sqlite` ; télécharge 1,5 Go la première fois ([détails](doc/produits.md))|

## Sources

- **Aliments** : Anses. 2025. Ciqual French food composition table 2025. doi:10.5281/zenodo.17550133, licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr). KCalculator en garde sept valeurs pour 100 g et y ajoute des mesures de ménage.
- **Produits** : [Open Food Facts](https://fr.openfoodfacts.org), licence [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) ; photos sous licence [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.fr).
- **Recettes et photos d'aliments** : [TheMealDB](https://www.themealdb.com), lues sur son site par l'appli. Ni ses textes ni ses photos ne sont dans ce dépôt.
- **Saisons** : [Ademe](https://impactco2.fr/outils/fruitsetlegumes). **Low FODMAP** : pages publiques de [Monash University](https://www.monashfodmap.com), hôpitaux de Cambridge et du Gloucestershire, La Revue du Praticien.
- **Sports** : [Compendium of Physical Activities](https://pacompendium.com), 2024. **Allaitement** : [FAO, OMS et UNU](https://www.fao.org/4/Y5686E/y5686e0b.htm), 2004.
- **Bibliothèques et police** : [licences.txt](public/licences.txt) ; police [Manrope](https://fonts.google.com/specimen/Manrope), licence OFL.

Le code n'a pas de licence : il se lit, il ne se réutilise pas sans accord. Les deux bases gardent la leur.
