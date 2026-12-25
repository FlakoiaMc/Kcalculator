# Les maquettes de la V2

Le design validé : une page et une image par écran, et les fichiers d'où elles viennent. Le tableau des écrans est dans la partie 6 de [PRD v2.md](../../PRD%20v2.md).

## Ce qui est vrai, ce qui est un exemple

- La journée est inventée, ses chiffres sont justes : `decor.json` contient des aliments Ciqual et leurs grammes ; les fonctions de l'appli en tirent les mêmes calories, score compris.
- Vrai : les lasagnes et la moussaka emballées, d'Open Food Facts ; les deux moussakas, de TheMealDB.
- Exemple : les autres recettes, leurs catégories, « 12 recettes » et les nombres d'Analyse.

## Refaire les maquettes

```
node doc/specs/v2/maquettes/source/construire.mjs              # pages, jetons.css, jetons.json
node doc/specs/v2/maquettes/source/construire.mjs --captures   # et leurs images, contrôlées comme les écrans de l'appli
node doc/specs/v2/maquettes/source/comparer.mjs <dossier>      # des captures de l'appli face aux maquettes
```

`source/kit.mjs` porte les couleurs et les composants, `jetons.mjs` les codes exportés, `jour.mjs`, `recettes.mjs` et `analyse.mjs` les écrans, `canevas.mjs` la version en ligne. `ecartees/` garde les pistes abandonnées : jauges à points et en anneau, écrans sombres.

## Crédits des images

- Aliments détourés, moussakas : TheMealDB. Emballages : Open Food Facts, CC BY-SA.
- Plats et frigo : Unsplash, licence Unsplash. Liste : [images/credits.md](images/credits.md).
- **Le dépôt est public** depuis le 25 décembre 2026. Les images de TheMealDB (`images/aliments/`, `images/plats/moussaka*.webp`), les captures et les planches qui les montrent restent donc sur le PC : `.gitignore` les écarte, `scripts/depot.test.ts` y veille. Les conditions de TheMealDB permettent de lire ses images par leurs adresses, pas de les republier. `construire.mjs --captures` refait les captures quand les images sont là.
