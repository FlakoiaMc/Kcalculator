# KCalculator

Suivi des calories et des macros, en français, pour iPhone. L'appli s'installe depuis Safari, marche sans réseau et sans compte. Les repas restent sur l'iPhone.

- Noter un aliment en trois gestes, copier un repas ou la veille entière.
- Voir ce qu'il reste dans la journée : calories, protéines, glucides, lipides.
- Une valeur inconnue s'affiche « ? », jamais zéro.

## Installer sur l'iPhone

1. Ouvre l'adresse de l'appli dans Safari, avec du réseau.
2. Touche Partager, puis « Sur l'écran d'accueil », puis « Ajouter ». Depuis iOS 26, Partager se range derrière « ••• » ; laisse « Ouvrir comme app web » activé.
3. Lance KCalculator depuis son icône.

## Sauvegarder et retrouver ses repas

**Supprimer l'icône efface les repas.** Seul un fichier exporté permet de les retrouver.

- **Sauvegarder** : Réglages, « Exporter », puis range le fichier `kcalculator-AAAA-MM-JJ.db` hors de l'appli, dans Fichiers par exemple.
- **Retrouver** : Réglages, « Importer », puis choisis le fichier. Il remplace tout ce que contient l'appli, après confirmation.

**Si l'appli ne s'ouvre plus** parce que sa base est abîmée : supprime l'icône, réinstalle l'appli, puis importe ta dernière sauvegarde. Ce qui a été noté depuis cette sauvegarde est perdu.

## Développer

Il faut Node 22.18 ou plus récent. Pour commencer : `npm install`, puis `npx playwright install chromium webkit`.

|Commande|Effet|
|---|---|
|`npm run dev`|Ouvre l'appli sur le PC|
|`npm run verif`|Types, tests, construction, essais dans le navigateur|
|`npm run ciqual`|Refait `public/ciqual.sqlite`|
|`npm run pack`|Refait `public/produits_fr.sqlite` ; télécharge 1,5 Go la première fois ([détails](doc/produits.md))|

## Sources

- **Aliments** : Anses. 2025. Ciqual French food composition table 2025. doi:10.5281/zenodo.17550133, licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr). KCalculator en garde sept valeurs pour 100 g et y ajoute des mesures de ménage.
- **Produits** : [Open Food Facts](https://fr.openfoodfacts.org), licence [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
