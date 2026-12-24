# Décisions et contrats, étape par étape

Complète `plan.md` : ce que le PRD laisse ouvert, décidé juste avant de construire l'étape. Le PRD gagne en cas de désaccord.

## Règles communes à toutes les étapes

1. **Ton dossier temporaire** est `<scratchpad>/<étape>-<ton nom>`. Laisse tes fichiers derrière toi : n'efface rien, ni là ni
   ailleurs, l'utilisateur devrait valider chaque effacement. Un fichier suivi devenu inutile part par `git rm`, chez l'intégrateur.
   Pas de jonction ni de lien vers `node_modules`.
2. **Un essai au bon étage.** Une règle de calcul ou de requête se prouve dans Node ; un essai de navigateur prouve un geste, un
   affichage, un stockage. La suite de navigateur entière doit tenir en deux minutes : un essai qui dépasse deux secondes se découpe
   ou se simplifie.
3. **Regarde tes écrans** avec l'outil Read, en clair et en sombre, à 390 de large, puis à 320 et à 200 % de texte. Un écran que tu
   n'as pas regardé n'est pas fini.
4. **Les modèles** des écrans sont dans `src/ui/gallery/` et le mode d'emploi du kit en tête de `src/ui/kit/index.ts`. Un besoin que
   le kit ne couvre pas se demande à l'intégrateur, sauf si ta mission te donne le kit.
5. **Erreurs attendues** (réseau, saisie, fichier) : une phrase à l'écran et une action. Le panneau d'erreur à copier reste pour
   l'imprévu.
6. **L'utilisateur est absent.** N'utilise pas de commande qui attend sa validation quand rien ne l'exige : ni effacement, ni
   installation. `npm run verif` et `git commit` sont pour l'intégrateur et le correcteur, une fois leur travail fini ; pendant la
   mise au point, lance directement l'outil sur tes fichiers (`node --test …`, `npx tsc --noEmit`, `npx playwright test …`).

## Étape 1b : les écrans du journal

| Sujet | Décision |
|---|---|
| + d'un résultat (A11) | Ajoute, vide le champ et garde le clavier : l'aliment suivant se tape aussitôt. La liste vient de changer sous le doigt : un second toucher dans les 400 ms n'ajoute rien. |
| Toucher un résultat (A11) | Ajoute, ferme la feuille, ouvre l'entrée avec l'éditeur de cette ligne ouvert. |
| « Copier d'hier » dans la feuille | Copie, ferme la feuille, annonce. Absent dès qu'un texte est tapé, et quand la feuille complète une entrée. |
| « Créer » (A12) | Dernière rangée de toute recherche d'au moins deux lettres, même quand des aliments répondent. « Enregistrer » crée la fiche, l'ajoute à l'entrée et revient à la feuille, champ vidé. |
| Fiche personnelle | « Modifier la fiche » et « Supprimer la fiche » dans le menu de sa rangée, dans la recherche et dans l'entrée. La suppression se confirme : « Les repas déjà notés gardent leurs valeurs. » |
| Changer l'aliment (J13) | `openSheet({ name: 'add', entryId, replaceLineId })` : même feuille, titre « Changer l'aliment », sans « Copier d'hier » ni compte. Un toucher remplace, ferme, et rouvre l'éditeur de la ligne. |
| Éditeur de quantité (J12) | Dans la ligne, une seule ouverte à la fois. `push({ name: 'entry', entryId, lineId })` ouvre la bonne. |
| « Noter à nouveau » (J18) | L'écran ne bouge pas ; l'annonce dit « Noté aujourd'hui à 12:30. », avec « Annuler ». |
| Supprimer depuis l'entrée | Retour à l'accueil, annonce avec « Annuler ». Dernière ligne retirée : pareil. |
| Valeur inconnue | Sous l'addition, « 1 ligne à compléter » ouvre la première entrée concernée, sur sa ligne. |
| Sans cible | L'accueil dit ce qui est mangé et propose « Choisir mes cibles ». L'écran Cibles s'ouvre vide, sans nombre suggéré ; les glucides se remplissent dès que les trois autres sont là. |
| Changer de jour | Titre, chiffres et journal changent ensemble, jamais le titre d'un jour sur les repas d'un autre. |
| Jour affiché dans le passé ou le futur | + et « Copier d'hier » écrivent ce jour-là. « Noter à nouveau » vise toujours aujourd'hui. |

Contrats ajoutés :

```ts
// nav.ts
{ name: 'add'; entryId?: number; replaceLineId?: number }                // J13, déjà en place
// src/core/foodForm.ts : bornes d'A12, avec leur message
foodProblem(input: FoodInput): { field: keyof Values | 'name' | 'unit'; text: string } | null
// e2e/app.ts
addFood(page, recherche, nom): Promise<void>      // tape, touche le +, attend le compte en bas de la feuille
```

Pièges relevés en construisant les fondations :

- **Recherche (A9, A10)** : `search` avec une limite large, trois « déjà utilisés » au plus d'abord (`recentFoodIds(db, -1)` les rend
  tous), puis coupe à vingt ; sinon, « Huile du… » de l'utilisateur tombe hors de la liste. Le seuil de deux lettres est à l'écran.
  Garde `useDeferredValue` et `memo` d'`AddSheet.tsx` : la lettre tapée s'affiche avant les résultats. Garde `draft.search`.
- **Premier aliment (J5)** : `createEntry` et `addFood` dans le même `write`. Un échec entre les deux laisserait une entrée vide,
  lue comme une analyse en attente.
- **Doubles touchers** : `copyDay` appelé deux fois copie deux fois ; retirer une ligne déjà partie lève une erreur.
- **Fiche (A12)** : toute la saisie dans un seul `useDraft('draft.food', …)`, comme `DemoFood` de la galerie. `foodProblem` refuse une
  mesure nommée « g », « ml » ou « pièce » : elle remplacerait l'unité de base.
- **Quantité (J12)** : les bornes valent pour une saisie, pas pour un calcul. 600 g de beurre font 120 noisettes ; ramener à 100
  changerait le poids. Si la fiche ne se compte plus comme la ligne (`food.basis` ≠ `line.basis`), passe `[]` à `unitChoices`.
- **Cibles (C1, C2)** : `link` part de la cible telle qu'à l'entrée dans le champ ; sinon, retaper les mêmes glucides déplace les
  calories de 1 ou 2. « Retire 27 g » ne se propose que si la cible contient ces 27 g : `excess` ne le vérifie pas.

| Agent | Fichiers | Port |
|---|---|---|
| accueil | `screens/Home.tsx`, `src/ui/home/`, `e2e/accueil*.spec.ts` | 4210 |
| ajouter | `screens/AddSheet.tsx`, `screens/FoodScreen.tsx`, `src/ui/add/`, `src/core/foodForm*.ts`, `e2e/ajouter*.spec.ts`, `e2e/aliment*.spec.ts`, `addFood` dans `e2e/app.ts` | 4220 |
| entrée | `screens/EntryScreen.tsx`, `screens/TargetsScreen.tsx`, `src/ui/entry/`, `e2e/entree*.spec.ts`, `e2e/cibles*.spec.ts` | 4230 |
| essais | `e2e/etape-1*.spec.ts` | 4240 |

## Étape 2 : installation, sauvegarde, mises à jour

| Sujet | Décision |
|---|---|
| Onglets | Accueil et Réglages : la barre apparaît. Progrès viendra à l'étape 8. |
| Réglages, de haut en bas | Cibles (les quatre nombres, ou « À choisir ») ; Sauvegarde (état, « Exporter », « Importer ») ; Stockage ; Sources ; Version (celle de l'appli, celle de Ciqual). Chaque étape suivante y ajoute sa section à l'endroit que dit la partie 6. |
| Date du dernier export (D6) | `export.last` s'écrit avant de lire les octets, pour que le fichier porte sa propre date, et revient à l'ancienne si le partage est annulé. Jamais exporté : « Aucune sauvegarde. », et l'invitation passe en avant 30 jours après le premier repas noté. |
| Partage (D6) | `navigator.canShare({ files })`, sinon téléchargement. Les octets sont prêts avant le toucher ou lus assez vite pour rester dans le geste ; iOS refuse quand même : un second bouton « Partager le fichier » reprend les octets déjà lus. |
| Contrôle d'un fichier (D7) | Dans une base provisoire : `integrity_check`, `foreign_key_check`, puis `sqlite_schema` identique à celui de sa version, rien de plus (ni déclencheur, ni table étrangère). Un fichier en mode WAL s'ouvre aussi (octets 18 et 19 de l'en-tête). |
| Refus | Étranger ou abîmé : le texte du PRD. Trop récent : « Cette sauvegarde vient d'une version plus récente de KCalculator. Rien n'a changé. » |
| Confirmation | « 412 entrées, du 3 mars au 24 décembre 2026. » puis « Les 128 entrées de cet iPhone seront remplacées. », « Remplacer », « Annuler ». |
| Remplacement | Tout ou rien, même si l'appli meurt au milieu : une transaction ou un échange de fichiers, jamais un écrasement en place. Les brouillons du fichier sont effacés. Ensuite : Ciqual remise à la version de l'appli (A7), écrans et recherche relus, sans recharger la page. |
| Installer (D10) | Sur iPhone hors mode installé, l'écran remplace toute l'appli : aucune base ouverte, rien d'écrit. Depuis iOS 26, Partager se range derrière « ••• », à côté de l'adresse, et la feuille propose « Ouvrir comme app web », à laisser activé : l'écran le dit. Hors de Safari : « Ouvre cette page dans Safari. » |
| Nouvelle version (D11) | Cherchée au lancement et au retour au premier plan. Bandeau discret, au-dessus de la barre d'onglets, jamais par-dessus un champ ou une feuille. « Recharger » retrouve la saisie en cours (D4). |
| Sources (D8) | L'écran et `README.md` portent la mention de l'Anses de `doc/ciqual.md`, mot pour mot. |
| Base abîmée au lancement | L'écran d'erreur propose « Importer une sauvegarde ». |
| Publication | `.github/workflows/publier.yml` : `npm ci`, navigateurs Playwright, `npm run verif`, puis Pages, à chaque envoi sur `main`. Rien n'est envoyé tant que l'utilisateur n'a pas dit oui. |

Contrats :

```ts
// src/db/web.ts, WebDatabase
exportBytes(): Promise<Uint8Array>                                       // la base entière, transactions finies
replaceWith(bytes: Uint8Array): Promise<void>                            // tout ou rien
// src/db/backup.ts, sans navigateur : se teste avec node:sqlite
type Refusal = 'foreign' | 'damaged' | 'newer'
interface BackupSummary { entries: number; from: string | null; to: string | null }
inspect(candidate: Db): Promise<BackupSummary>                           // lève BackupError(reason: Refusal) ; migre un fichier plus ancien
summary(db: Db): Promise<BackupSummary>
backupName(day: string): string                                          // kcalculator-2026-12-24.db
// src/ui/backup.ts
useLastExport(): { text: string; due: boolean } | undefined
exportBackup(): Promise<void>                    openBackup(file: File): Promise<void>      // contrôle, confirmation, remplacement, annonce
// src/ui/update.ts
startUpdates(): void                             <UpdateBanner />                           // branché dans Shell par l'intégrateur
// src/boot/install.ts
mustInstall(page: Window): boolean               // iPhone, hors mode installé
```

| Agent | Fichiers | Port |
|---|---|---|
| sauvegarde | `src/db/backup*.ts`, `src/db/web.ts`, `src/db/worker.ts`, `src/ui/backup.ts`, `e2e/banc/`, `e2e/sauvegarde*.spec.ts` | 4210 |
| réglages | `screens/Settings.tsx`, `screens/SourcesScreen.tsx`, `src/ui/settings/`, `README.md`, `App.tsx`, `nav.ts`, `e2e/reglages*.spec.ts` | 4220 |
| installation | `src/boot/`, `src/main.tsx`, `src/ui/update*`, `vite.config.ts`, `playwright.config.ts`, `.github/`, `e2e/installer*.spec.ts`, `e2e/mise-a-jour*.spec.ts` | 4230 |
| essais | `e2e/etape-2*.spec.ts` | 4240 |

## Étape 3 : codes-barres et produits

À lire avant : `verifications.md`, étape 3 (filtre `countries`, préfixe `xx:` des marques).

| Sujet | Décision |
|---|---|
| Scanner | Un écran poussé : caméra, cadre, « Prendre le code en photo », « Taper le code ». Le code lu, la caméra se fige et la fiche monte par-dessus : nom, marque, quatre valeurs, quantité, « Ajouter », « Et un autre ». |
| « Et un autre » (P1) | Ajoute, garde la caméra et l'entrée. « Ajouter » ajoute et revient au journal (3 gestes depuis l'accueil). |
| Même code relu | La caméra voit encore le code qu'elle vient de lire : il ne compte à nouveau qu'une fois sorti du cadre pendant une seconde. |
| Code tapé | La clé de contrôle se vérifie avant l'appel : « Ce code n'est pas complet ou contient une erreur. » |
| Quantité proposée | A11 d'abord (dernière notée), sinon la part de l'emballage, sinon 100 g ou 100 ml. |
| Produit inconnu (P7) | « Créer » ouvre la fiche, code gardé ; « Choisir un aliment » ouvre la recherche ; « Plus tard » ajoute la ligne à compléter. |
| Code de magasin (P2) | « Ce code est propre au magasin. », « Créer » et « Choisir un aliment ». Ni appel, ni ligne en attente : il ne sera jamais trouvé. |
| Ligne à compléter (P8) | Nom « Produit 3000000000001 », valeurs « ? », « valeurs à venir ». Sa quantité s'édite. Remplie, elle prend nom, base et valeurs ; sa quantité reste. |
| File des codes | Au lancement, au retour du réseau et au premier plan ; un code à la fois, une fois par lancement, sans dépasser 15 par minute ; muette, sauf une annonce : « 2 produits complétés ». |
| Limites d'Open Food Facts | Atteintes : « Trop de recherches d'un coup. Réessaie dans 20 s. » Aucun appel ne part. |
| Badge (P5) | Produits et fiches personnelles. Ciqual a été contrôlée à l'import (A6) : pas de badge, et `check` n'y tourne pas, il en accuserait 45 à tort, dont 41 avec alcool. Une fiche corrigée est jugée sur ses valeurs corrigées. |
| Kilojoules (P5) | « 1 046 kcal, ce sont sans doute des kilojoules : 250 kcal ? », bouton « Corriger », qui passe par P6. |
| Corriger (P6) | « Corriger la fiche » dans le menu d'un résultat ou d'une ligne : mêmes champs que la fiche personnelle, sans le nom ; « Revenir aux valeurs d'origine ». Depuis une ligne, cette ligne relit la fiche, les autres non. |
| Produits en ligne (P9) | Dernière rangée avant « Créer », dès deux lettres. Un appui, un appel. Le + lit la fiche par son code puis ajoute, comme un résultat ordinaire. |

Contrats :

```ts
// src/core/barcode.ts
normalizeBarcode(raw: string): string | null      // 8 ou 13 chiffres (P2)
isStoreCode(code: string): boolean                hasValidKey(code: string): boolean
// src/off/product.ts, contrôlé par zod, tableau des pièges de la partie 9
interface Product extends Values { code: string; name: string; brand: string | null; basis: 'g' | 'ml'; units: FoodUnit[]; quality_note: string | null }
readProduct(json: unknown, code: string): Product | null                 // null : inconnu
// src/off/client.ts
class OffError extends Error { reason: 'offline' | 'timeout' | 'busy' | 'server'; retryIn?: number }
fetchProduct(code: string): Promise<Product | null>
interface OnlineHit { code: string; name: string; brand: string | null; quantity: string | null }
searchOnline(text: string): Promise<OnlineHit[]>
// src/off/lookup.ts : l'ordre de P3
type Lookup = { found: 'food'; foodId: number } | { found: 'store' | 'unknown' | 'offline' }
lookup(code: string): Promise<Lookup>             startQueue(): void
// src/db/products.ts
foodByBarcode(db, code): Promise<number | null>   saveProduct(db, product: Product): Promise<number>
addPending(db, entryId, code, q?: Quantity): Promise<number>             pendingCodes(db): Promise<string[]>
fillPending(db, foodId): Promise<number>
correctFood(db, foodId, values: Partial<Values>): Promise<void>          resetFood(db, foodId): Promise<void>
rereadLine(db, lineId): Promise<void>             // P6 : cette ligne relit sa fiche
// src/scan/
readCode(image: ImageData | Blob): Promise<string | null>                // decode.ts, zxing-wasm servi par l'appli
openCamera(video: HTMLVideoElement, onCode: (code: string) => void): Promise<() => void>          // camera.ts, lève CameraError
// nav.ts
{ name: 'scanner'; entryId?: number; replaceLineId?: number }
{ name: 'food'; foodId?: number; seedName?: string; barcode?: string; lineId?: number }           // lineId : corriger depuis une ligne
```

| Agent | Fichiers | Port |
|---|---|---|
| produits | `src/core/barcode*.ts`, `src/off/`, `src/db/products*.ts`, `e2e/produits*.spec.ts` | 4210 |
| scanner | `src/scan/`, `screens/ScannerScreen.tsx`, `src/ui/scan/`, `vite.config.ts`, `playwright.config.ts`, `e2e/scanner*.spec.ts` | 4220 |
| fiches | `screens/FoodScreen.tsx`, `screens/AddSheet.tsx`, `screens/EntryScreen.tsx`, `src/ui/add/`, `src/ui/entry/`, `nav.ts`, `App.tsx`, `e2e/fiche*.spec.ts`, `e2e/en-ligne*.spec.ts` | 4230 |
| essais | `e2e/etape-3*.spec.ts` | 4240 |

## Étape 4 : photo, phrase, étiquette

À lire avant : `verifications.md`, étape 4. Son tableau d'erreurs complète celui du PRD ; en cas de doute, c'est lui qui est relevé.

| Sujet | Décision |
|---|---|
| Clé (I1) | `localStorage['kcal.key']`, lue par `src/ai/key.ts` seul. Champ masqué, « Vérifier », puis « Clé vérifiée. » ; « Retirer la clé ». Une clé `sk-ant-admin…` est refusée sans appel. Le lien du plafond mène à la page des limites de dépense. |
| Ce qui part (partie 16) | Écrit sous la clé : « Une photo ou une phrase part chez Anthropic, qui la garde jusqu'à 30 jours, davantage si un contrôle de sécurité la signale. Elle n'entraîne aucun modèle sans ton accord. » |
| Sans clé | « Détailler avec l'IA », Photo et Étiquette restent visibles ; toucher l'un d'eux donne la phrase du PRD et « Ouvrir Réglages ». Rien n'est mis en attente. |
| « Détailler avec l'IA » (I4) | Rangée sous les résultats dès trois lettres. Crée l'entrée à part, ferme la feuille, retour au journal : la carte porte le texte et « Analyse en cours ». |
| Photo (I5) | L'image réduite est rangée avant l'entrée et son analyse, écrites ensemble : l'appli tuée entre les deux laisse au pire une photo orpheline, effacée au lancement (D12). |
| Carte en attente | Son nom, puis « Analyse en cours », « En attente du réseau » ou « Analyse ratée ». Jamais « 0 kcal ». L'accueil dit « 1 repas en attente » et y mène. |
| Lien ligne et réponse (I10) | Une ligne née de l'IA a pour position son rang dans `lignes`. Une ligne ajoutée à la main prend une position au-delà : elle n'hérite jamais des alternatives d'une ligne retirée. |
| « ≈ » (I9) | Sur la carte et dans l'entrée, avec « C'est bon ». Les deux lignes les plus caloriques passent en avant : « À vérifier d'abord ». Une ligne supposée porte « supposé ». |
| Hors de 1 à 2 000 g (I8) | La ligne est notée avec le poids de l'IA et porte « poids à confirmer » jusqu'à ce qu'on touche sa quantité ou « C'est bon ». |
| Correction (I14) | Une feuille : la phrase, puis les différences à cocher, « Appliquer ». Fermée pendant l'appel, elle se retrouve dans l'entrée : « Correction prête ». |
| Étiquette (I15) | Hors file : l'utilisateur attend devant l'écran, avec « Annuler ». La fiche s'ouvre remplie, il l'accepte, elle s'ajoute à l'entrée. Un produit déjà connu (code gardé) est corrigé, pas doublé. |
| Calories d'une entrée (J20) | Toucher le nombre l'édite. Champ bloqué : « Il manque des valeurs. » |
| Part d'une macro (J21) | Toucher une macro remplace les calories des lignes par leurs grammes de cette macro ; toucher à nouveau revient aux calories. |
| Modèles (I2) | Réglages, sous la clé : Photo et étiquette, Texte, chacun Sonnet 5.6 ou Haiku 5.5. |
| Retour au premier plan | iOS coupe un appel quand l'appli passe derrière : cela compte comme une coupure du réseau, pas comme un essai. |

Contrats :

```ts
// src/ai/contract.ts, écrit par npm run schema depuis reference/ia ; un test compare
CONTRACT_VERSION: number      ANALYSIS, CHOICE, LABEL: { system: string; schema: object }
// src/ai/answers.ts : zod strict, casse des énumérations ramenée en minuscules
interface AiLine { ligne; nom; termes; alternatives; marque; etat; quantite; unite; grammes; origine }      // noms du schéma
readAnalysis(json: unknown): { statut; message; nom_entree; lignes: AiLine[] }      readChoice(json)      readLabel(json)       // lèvent AnswerError
// src/ai/client.ts
type AiReason = 'offline' | 'no_key' | 'key_refused' | 'blocked' | 'no_credit' | 'busy' | 'refused' | 'bad_answer'
class AiError extends Error { reason: AiReason; retryIn?: number }       // les relances du tableau sont faites ici
ask(usage: 'photo' | 'text' | 'choice' | 'label', input: { text?: string; photo?: Blob }, signal?): Promise<{ json: unknown; model: string }>
checkKey(key: string): Promise<void>
// src/ai/photos.ts : IndexedDB 'kcalculator-photos'
savePhoto(photo: Blob): Promise<string>           loadPhoto(name: string): Promise<Blob | undefined>       sweepPhotos(kept: readonly string[]): Promise<void>
reducePhoto(file: Blob): Promise<Blob>            // image.ts : 1 344 px, JPEG 0,8, sans EXIF, dans le bon sens
// src/core/match.ts (I6, I8) et src/core/diff.ts (I14), purs
candidates(line: AiLine, foods: readonly Prepared<FoodItem>[], used: ReadonlySet<number>): Hit<FoodItem>[]        // huit au plus
sure(line: AiLine, hits: readonly Hit<FoodItem>[]): FoodItem | null      // sans IA : même état, palier 0, couverture 1
toQuantity(line: AiLine, basis: Basis, units: readonly FoodUnit[]): { quantity: Quantity; odd: boolean }
diffLines(current: readonly EntryLine[], answer: readonly AiLine[]): Change[]       // gardée, changée, ajoutée, retirée ; checked
// src/db/analysis.ts
requestAnalysis(db, { day, time, name, text?, photo? }): Promise<number>            // entrée et analyse ensemble
requestCorrection(db, entryId, text): Promise<void>                      retryAnalysis(db, entryId)      cancelAnalysis(db, entryId)
analysisOf(db, entryId): Promise<AnalysisView | null>                    fillEntry(db, analysisId, lines): Promise<void>      applyChanges(db, analysisId, changes)
approve(db, entryId): Promise<void>               // « C'est bon »       remember(db, line: AiLine, foodId): Promise<void>      // I10
// src/ai/queue.ts
startAnalyses(): void                             // lancement, retour du réseau, premier plan ; une à la fois
```

Pièges :

- **Clé d'un résultat (I6)** : `key[0] === 0` est le palier 0, `key[4] === -1` la couverture 1. À lire seulement si `close` est faux : la
  clé d'un résultat proche est décalée d'un cran.
- **Millilitres (I8)** : fiche en ml et quantité en ml, `unit_amount` vaut 1. Avec grammes ÷ quantité, 200 ml s'afficheraient 206 ml.
- **Ajout à la main pendant l'attente (I12)** : `addFood` n'annule pas l'analyse ; c'est à la file de le faire.

| Agent | Fichiers | Port |
|---|---|---|
| appel | `src/ai/contract.ts`, `answers*`, `client*`, `key*`, `image*`, `photos*`, `scripts/sync-schema.ts`, `src/ui/settings/`, `e2e/cle*.spec.ts` | 4210 |
| rapprochement | `src/core/match*`, `src/core/diff*`, `src/db/analysis*`, `src/ai/queue*`, `src/ai/analyse*`, `e2e/analyse*.spec.ts` | 4220 |
| saisie | `screens/AddSheet.tsx`, `src/ui/add/`, `screens/LabelScreen.tsx`, `screens/Home.tsx`, `src/ui/home/`, `nav.ts`, `App.tsx`, `e2e/photo*.spec.ts`, `e2e/etiquette*.spec.ts` | 4230 |
| entrée | `screens/EntryScreen.tsx`, `src/ui/entry/`, `screens/CorrectionSheet.tsx`, `e2e/relecture*.spec.ts`, `e2e/correction*.spec.ts` | 4250 |
| essais | `e2e/etape-4*.spec.ts` | 4240 |

## Étape 5 : setups et estimation

| Sujet | Décision |
|---|---|
| Chemins | Cibles s'ouvre depuis l'addition et depuis Réglages. En tête, une rangée « Setup » porte le nom de l'actif et mène à Setups ; sous les champs, « Estimer mes calories ». |
| Enregistrer Cibles (C4, C8) | Modifie le setup actif ; sans setup, crée « Mes cibles ». Un setup estimé changé à la main devient `adjusted` et garde sa trace. |
| Nom unique (C7) | Comparé sans accents ni casse. Pris, en renommant : « Ce nom est déjà pris. » Pris, en créant depuis un objectif : « Sèche 2 », puis « Sèche 3 ». |
| Supprimer un setup | Se confirme : « Les jours passés gardent leur cible. » L'actif n'a pas ce bouton, mais la phrase « Active un autre setup pour supprimer celui-ci. » |
| Choisir un objectif (C9) | Ouvre l'estimation, objectif réglé. Le setup ne naît qu'à « Utiliser ». Depuis Cibles, « Utiliser » remplit le setup actif. |
| Saisie de l'estimation (C18) | Corps et semaine se gardent dès qu'une valeur est valable ; objectif et g/kg dans `draft.estimator`. « Fermer » ne change ni cible, ni setup, ni pesée. |
| Poids (C10) | Prérempli par la dernière pesée. Il devient la pesée du jour à « Utiliser » ou « Ajuster ». |
| Corps incomplet | « Il manque : taille, poids. » dans l'ordre de l'écran. Une valeur hors bornes compte comme manquante et le champ dit ses bornes. |
| Plancher (C17) | Le bas de l'écran remplace « Utiliser » par « Utiliser 1 718 » et « Garder 1 657 » ; les macros affichées suivent le choix en cours. |
| « Voir le calcul » (C19) | Se déplie dans l'écran, avec les nombres de l'utilisateur, jamais une formule sans eux. |
| Textes d'aide | Tirés de `reference/kcalculator-v1.html`, au ton de la partie 16. |

Contrats :

```ts
// src/core/activities.ts : tables de golden.json ; un test compare
GOALS   DAY_LINES   ACTIVITIES   MARGIN = 0.12                  metOf(id: string, pace?: number): number
// src/core/estimate.ts (C13), noms anglais, mêmes calculs que moteur-corrige.mjs, round de numbers.ts
interface Body { sex: 'male' | 'female'; birth: string | null; height: number | null; body_fat: number | null; formula: 'mifflin' | 'katch' }
interface Week { hours: Record<string, number>; mets: Record<string, number>; sports: { id: string; hours: number; pace?: number }[] }
estimate(input: { body: Body; kg: number; today: string; week: Week; goal: Goal; proteinPerKg: number; fatPerKg: number; sportMode: 'included' | 'daily' }): Estimate
missing(body: Body, kg: number | null, today: string): string[]          atFloor(estimate: Estimate): Estimate      // C17
// src/db/setups.ts
listSetups(db): Promise<Setup[]>                  // l'actif en tête        activeSetup(db): Promise<Setup | null>
createSetup   duplicateSetup   renameSetup   deleteSetup   activateSetup(db, id, today)
useEstimate(db, { estimate, goal, setupId: number | null, today }): Promise<number>       // C18 ; null : crée
// src/db/body.ts
readBody   writeBody   readWeek   writeWeek   weigh(db, day, kg)   lastWeighing(db, day): Promise<{ day: string; kg: number } | null>
// nav.ts
{ name: 'setups' }     { name: 'estimate'; goal?: GoalId; forNew?: boolean }       { name: 'targets'; proposed?: Target }
```

| Agent | Fichiers | Port |
|---|---|---|
| moteur | `src/core/estimate*`, `src/core/activities*`, `src/db/setups*`, `src/db/body*`, `src/db/targets*` | 4210 |
| setups | `screens/SetupsScreen.tsx`, `screens/TargetsScreen.tsx`, `src/ui/setups/`, `src/ui/settings/`, `nav.ts`, `App.tsx`, `e2e/setups*.spec.ts`, `e2e/cibles*.spec.ts` | 4220 |
| estimation | `screens/EstimateScreen.tsx`, `src/ui/estimate/`, `e2e/estimation*.spec.ts` | 4230 |
| essais | `e2e/etape-5*.spec.ts` | 4240 |

## Étape 6 : recettes, favoris, copies

| Sujet | Décision |
|---|---|
| Éditer une recette | Comme une entrée : chaque changement s'écrit aussitôt, mêmes lignes, même éditeur, même feuille d'ajout (`recipeId`). Quittée sans ligne, elle disparaît. |
| Créer | « Créer la recette “chili” » sous « Créer “chili” », ou « Enregistrer comme recette » dans le menu d'une entrée : ses lignes telles quelles, pour une portion (R1, R5). |
| Noter (R2, R3) | Le + ajoute une portion. Toucher la rangée ouvre le choix : portions, ou grammes servis si le plat est pesé ; « Ajouter ». |
| Autre aliment après une recette (R4) | Une entrée née à 0,83 portion multiplierait le yaourt ajouté ensuite. À la première addition par la feuille, ses lignes absorbent les portions, qui reviennent à 1 : même total, et le yaourt compte entier. |
| Favoris (R6) | Étoile dans le menu d'un résultat et sur la fiche. Champ vide : favoris, puis derniers utilisés, vingt en tout. Pendant une recherche : favoris d'abord parmi les trois. |
| « Copier vers… » (J22) | Dans le menu d'une carte, d'un intertitre de repas et du jour. Calendrier à choix multiple, « 3 entrées sur 2 jours », « Copier », annonce avec « Annuler ». Mêmes heures, mêmes repas ; une entrée en attente reste (I16). |
| Recette supprimée | Se confirme. Les repas notés ne changent pas. |

Contrats :

```ts
// src/db/recipes.ts
recipeView(db, id)   recipeItems(db)   createRecipe(db, { name, entryId? })   setRecipe(db, id, { name?, yield_portions?, cooked_weight? })
addRecipeFood   setRecipeQuantity   changeRecipeFood   removeRecipeLine(db, …): Promise<RecipeSnapshot>   restoreRecipe   deleteRecipe
logRecipe(db, recipeId, { entryId?, day, time, portions }): Promise<number>       portionsFor(recipe, grams: number): number
setFavorite(db, { foodId } | { recipeId }, on: boolean)
// src/db/journal.ts
copyTo(db, entryIds: readonly number[], days: readonly string[]): Promise<{ created: number[]; pending: number }>
// nav.ts
{ name: 'recipe'; recipeId: number; lineId?: number }     feuilles : { name: 'copy'; entryIds: readonly number[]; title: string }     { name: 'portion'; recipeId; entryId? }
```

| Agent | Fichiers | Port |
|---|---|---|
| recettes | `src/db/recipes*`, `src/db/journal*`, `src/ui/foods.ts`, `screens/AddSheet.tsx`, `src/ui/add/`, `e2e/recette-note*.spec.ts` | 4210 |
| fiche | `screens/RecipeScreen.tsx`, `src/ui/entry/` (lignes partagées), `nav.ts`, `App.tsx`, `e2e/recette-fiche*.spec.ts` | 4220 |
| copies | `screens/CopySheet.tsx`, `screens/Home.tsx`, `src/ui/home/`, `screens/EntryScreen.tsx`, `screens/FoodScreen.tsx`, `e2e/copier*.spec.ts`, `e2e/favoris*.spec.ts` | 4230 |
| essais | `e2e/etape-6*.spec.ts` | 4240 |

## Étape 7 : produits hors ligne

À lire avant : `verifications.md`, étape 7 (colonnes absentes de l'export).

| Sujet | Décision |
|---|---|
| Base du produit | Déduite de l'unité du contenu, sinon de la portion, sinon d'une catégorie de boissons ; à défaut, 100 g. Écart noté dans `PROGRESS.md`. |
| Contenu du pack | Code, nom, marque, base, sept valeurs, portion et contenu en mesures, rang. Aucun produit avec une anomalie (P5), aucun code de magasin, un seul produit par code normalisé (P2). |
| Taille | 15 Mo au plus : si 50 000 produits dépassent, garde les plus scannés qui tiennent et note le nombre. Nombres arrondis au centième. |
| Reproductible | Même export, même fichier. `meta.version` tirée du contenu, recopiée dans `src/db/pack-version.ts`. |
| Téléchargement (P11) | Après la première ouverture et l'arrivée de Ciqual, sans bloquer ni annoncer ; repris au lancement suivant s'il est coupé ; un pack abîmé est jeté et repris. Réglages dit « 50 000 produits hors ligne » ou « En cours ». |
| Mode données réduites | Le pack attend le Wi-Fi si le navigateur dit économiser les données ; sinon, il se charge. |
| Rangement | Un fichier à part, à côté de la base, jamais dans l'export. Il s'ouvre au premier besoin. |
| Recherche (P12) | Présélection FTS5 sur les racines de `search.ts`, 200 candidats au plus, puis tri A8. Les produits du pack passent après Ciqual et les aliments personnels, sous « Produits », avec leur marque. |
| Vitesse | Une frappe reste sous 100 ms, processeur ralenti quatre fois : la recherche dans le pack ne retarde jamais l'affichage des aliments. |
| Ordre de P3 | Aliment personnel, produit déjà utilisé, pack, réseau. |

Contrats :

```ts
// public/produits_fr.sqlite
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE product (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, brand TEXT, basis TEXT NOT NULL,
  kcal REAL, protein REAL, carbs REAL, fat REAL, fiber REAL, sugars REAL, salt REAL, serving REAL, content REAL) STRICT;      -- id : rang
CREATE VIRTUAL TABLE product_search USING fts5 (stems, content='', detail=none);
// src/db/pack.ts
productByCode(pack: Db, code: string): Promise<Product | null>           searchPack(pack: Db, query: string, limit?: number): Promise<Hit<PackItem>[]>
// src/db/web.ts
openPack(): Promise<Db | null>                    installPack(bytes: Uint8Array, version: string): Promise<void>
// src/ui/pack.ts
startPack(): void                                 usePack(): { state: 'ready' | 'loading' | 'absent'; products: number }
```

| Agent | Fichiers | Port |
|---|---|---|
| pack | `scripts/build-pack.ts`, `scripts/pack/`, `public/produits_fr.sqlite`, `src/db/pack*`, `doc/produits.md` | 4210 |
| hors ligne | `src/db/web.ts`, `src/db/worker.ts`, `src/ui/pack.ts`, `src/off/lookup*`, `src/ui/settings/`, `e2e/banc/`, `e2e/pack*.spec.ts` | 4220 |
| recherche | `screens/AddSheet.tsx`, `src/ui/add/`, `src/ui/foods.ts`, `e2e/recherche-pack*.spec.ts` | 4230 |
| essais | `e2e/etape-7*.spec.ts` | 4240 |

## Étape 8 : poids, sport, eau, progrès

| Sujet | Décision |
|---|---|
| Onglets | Accueil, Progrès, Réglages. |
| Progrès, de haut en bas | Poids (courbe, dernière pesée, « Peser », poids visé) ; moyennes (7, 30, 90) ; mangé contre budget ; série et jours notés ; IMC. |
| Courbes | Compétence `dataviz` avant d'en dessiner une. SVG à la main, sans bibliothèque. Un tableau équivalent pour VoiceOver. Ni rouge, ni flèche qui juge. |
| Pesée (S1) | « Peser » ouvre un champ au dixième, prérempli par la dernière. « Annuler » rend l'ancienne pesée du jour. |
| Moyennes (S3) | Jours finis seulement : ni aujourd'hui, ni un jour vide, en attente ou incomplet. « 2 100 kcal sur 2 jours ; 5 jours laissés de côté ». |
| Série (S5) | Compte jusqu'à hier si rien n'est encore noté aujourd'hui : la journée n'est pas finie. |
| Points du bandeau (J24) | Aujourd'hui en a un aussi. Sans cible : gris dès qu'une entrée existe. Le point double toujours un mot pour VoiceOver. |
| Fibres, sucres, sel (J23) | Une ligne sous les macros, « Fibres 12 g · Sucres 48 g · Sel 4,2 g », avec « au moins » s'il manque une valeur. |
| Séance (S6) | Feuille : recherche parmi 61 activités, les dernières d'abord ; durée ; allure pour la course ; calories nettes annoncées avant « Noter ». Gestes : +, Sport, activité, « Noter ». |
| Séance notée (S7) | Sous le journal, « Sport ». Se modifie, se supprime avec « Annuler ». Sport compris : « déjà comptée ». |
| Eau (S9) | Trois boutons dans la feuille d'ajout. Total du jour sur l'accueil, en litres, seulement s'il y en a ; le toucher l'édite. |
| Report (C21) | Interrupteur et plafond dans Réglages. S'écrit dans la ligne du jour de `target_period`. L'addition devient « 1 961 + 200 report − 633 ». |
| Remonter le report | Le reste d'hier dépend de celui d'avant-hier : le calcul remonte jusqu'au premier jour qui l'arrête, en une lecture, sans récursion SQL par jour. |
| Recalcul proposé (C22) | Une fois par pesée. « Plus tard » la fait taire jusqu'à la suivante. |
| MET 2024 (S8) | En dernier, en un commit à part, après les tests de C13 qui gardent les valeurs d'origine. |

Contrats :

```ts
// src/core/progress.ts
averages(days: readonly DayFact[], span: 7 | 30 | 90, today: string)     streak(days, today): { current: number; noted: number }
dayStatus(fact: DayFact | undefined): DayStatus                          bmi(kg: number, cm: number): number
// src/core/budget.ts : cible, sport, report ; exemples C20 et C21, modesSport de golden.json
budgets(facts: readonly DayFact[], periods: readonly TargetPeriod[]): Map<string, DayBudget>
// src/db/
workouts.ts   water.ts   progress.ts (dayFacts(db, from, to))   body.ts (goalWeight)   targets.ts (budgetOn, setRollover, setSportMode)
```

| Agent | Fichiers | Port |
|---|---|---|
| calcul | `src/core/progress*`, `src/core/budget*`, `src/db/workouts*`, `src/db/water*`, `src/db/progress*`, `src/db/targets*`, `src/db/body*` | 4210 |
| progrès | `screens/Progress.tsx`, `src/ui/progress/`, `e2e/progres*.spec.ts` | 4220 |
| sport et eau | `screens/WorkoutSheet.tsx`, `src/ui/sport/`, `screens/AddSheet.tsx`, `src/ui/add/`, `screens/SetupsScreen.tsx`, `src/ui/settings/`, `src/ui/estimate/`, `nav.ts`, `App.tsx`, `e2e/sport*.spec.ts`, `e2e/eau*.spec.ts` | 4230 |
| accueil | `screens/Home.tsx`, `src/ui/home/`, `screens/EntryScreen.tsx`, `src/ui/entry/`, `e2e/points*.spec.ts`, `e2e/report*.spec.ts` | 4250 |
| essais | `e2e/etape-8*.spec.ts` | 4240 |
