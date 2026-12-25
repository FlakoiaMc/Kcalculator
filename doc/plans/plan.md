# KCalculator, plan de construction

> Pour les agents : le PRD (`doc/specs/PRD v1.md`) dit quoi faire, ce plan dit ce qui a été décidé pour y arriver.
> Lis les deux avant de coder. En cas de désaccord, le PRD gagne : signale-le dans ton compte rendu.

**But** : construire les étapes du PRD, dans l'ordre, tests d'abord, chacune laissant une appli qui marche.
La façon de travailler à plusieurs agents a mûri en route : elle est dans `CLAUDE.md`, qui l'emporte sur la partie 1.

**Architecture** : calculs purs dans `src/core/`, requêtes SQL dans `src/db/` derrière l'interface `Db`, écrans React dans
`src/ui/`. Un écran écrit dans SQLite puis relit (D2) ; `zustand` ne garde que l'état d'écran.

**Pile** : React 19, Vite 8, TypeScript 7, `@sqlite.org/sqlite-wasm` 3.55, `zxing-wasm` 3, `zustand` 5, `zod` 4,
`vite-plugin-pwa` 2, Playwright 1.66. Rien d'autre.

## 1. Règles de travail

1. **Tests d'abord.** Écris le test, lance-le, vois-le échouer pour la bonne raison, écris le code minimal, vois-le passer.
   Ton compte rendu cite l'échec puis la réussite. Un nom de test commence par sa règle : `J5 …`, `A8 …`.
2. **Tes fichiers seulement.** Plusieurs agents partagent ce dossier en même temps. Ne touche que les fichiers de ta mission.
   Il te manque quelque chose ailleurs : dis-le dans ton compte rendu, ne le corrige pas toi-même.
3. **Pas de git** pendant une phase parallèle : ni commit, ni stash, ni checkout, ni reset. L'intégrateur commite.
4. **Essais en parallèle** : construis et essaie dans ton coin, `DIST_DIR=dist-<toi> E2E_PORT=<ton port>`.
   Une erreur de types dans le fichier d'un autre n'est pas la tienne : filtre la sortie de `tsc` sur tes fichiers.
5. **Va vite sans rien sauter** : lance ensemble ce qui est indépendant (types, tests, construction), et seulement tes fichiers
   d'essai pendant que tu travailles. `node --test chemin/du/test.ts` suffit pour un module.
6. **Documentation à jour** : avant d'écrire contre une bibliothèque, lis sa doc (Context7, ou ses types dans `node_modules`).
   Ces versions sont plus récentes que ta mémoire.
7. `doc/specs/reference/` est en lecture seule ; le PRD, lui, change avec l'appli. Là où le PRD écrit `reference/`, lis `doc/specs/reference/`.
8. Un hook de sécurité arrête une première écriture par fichier quand un motif lui rappelle un risque (appel de commande,
   HTML injecté, `format` suivi d'une parenthèse…). C'est un rappel : vérifie que ton code n'est pas concerné, corrige s'il
   l'est, puis renvoie. Préfère `match()` et `matchAll()` pour les expressions régulières.
9. Le code TypeScript lu par Node porte l'extension dans ses imports (`./numbers.ts`), sans `enum` ni propriété de constructeur.
10. Commentaires en français, courts, seulement pour dire pourquoi. Noms de code en anglais, vocabulaire de la partie 4.

## 2. Arbitrages

Là où le PRD laisse un choix, voici le nôtre. Les écarts constatés en route vont dans `PROGRESS.md`.

| Sujet | Décision |
|---|---|
| Nom d'entrée (J8) | Le premier nom garde sa majuscule. Les suivants la perdent, sauf si la deuxième lettre est aussi une majuscule (« BN »). |
| Dépassement avec une ligne « ? » (J19) | Le reste est négatif et il manque encore des calories : « au moins 120 de trop ». |
| Bandeau (J10) | Une semaine, du lundi au dimanche, celle du jour affiché. Un balayage change de semaine et garde le jour de la semaine. |
| « Copier d'hier » (J17) | Toujours ce libellé. Absent si la veille du jour affiché n'a aucune entrée copiable. Un double toucher ne copie qu'une fois. |
| Une seule ligne (J4) | Vaut aussi quand on retire l'avant-dernière ligne : la quantité est multipliée par les portions, qui reviennent à 1. |
| Annuler (J15) | L'annulation remet l'entrée entière telle qu'avant : mêmes identifiants, lignes, positions, portions, analyse. |
| Première modification (I9) | Changer une quantité, un aliment, retirer ou ajouter une ligne : `needs_review` passe à 0 et la ligne touchée à `origin = 'user'`. |
| Saisie interrompue (D4) | Quitter un écran exprès efface son brouillon. Seule une interruption (fermeture, rechargement) le garde : l'appli rouvre alors la feuille ou l'écran, texte compris. |
| Valeur manquante d'un aliment personnel (A12, P5) | « Un champ vide est inconnu » : les anomalies « … absent » de `controler` ne posent pas de badge sur une fiche personnelle. Sur un produit, si. |
| Fiche à la pièce (P5) | Les bornes de `controler` valent pour 100 g : à la pièce, seuls restent « sucres > glucides » et l'écart d'énergie. |
| 1 ml = 1 g (A13) | L'éditeur d'une ligne comptée en ml écrit « 1 ml compte pour 1 g ». |
| « Le plus récent » (A10, A11) | La dernière ligne écrite : le plus grand identifiant de ligne, quel que soit le jour noté. |
| Marque dans la recherche | Un produit se cherche sous « nom, marque ». |
| Première ouverture | L'accueil s'affiche tout de suite ; Ciqual se charge derrière. La recherche dit « La base d'aliments se prépare. » tant qu'elle n'est pas prête. |
| Identité git | Locale au dépôt, anonyme (partie 15 : ni nom). |

## 3. Carte des fichiers et contrats

Les types communs existent, `FoodItem` et `FoodInput` compris : `src/core/types.ts`. L'interface `Db` aussi : `src/db/db.ts` (`all`,
`get`, `run`, `batch`, `script`, `tx`). Moteur des tests : `openNode()` ; à l'ouverture : `openSchema(db)` de `src/db/migrate.ts`.

### 3.1 `src/core/`, calcul pur

`tsconfig.core.json` interdit tout appel au navigateur ou à Node. L'heure arrive toujours en paramètre.

```ts
// numbers.ts
round(x: number): number                          // plus grand entier ≤ x + 0,5
roundTo(x: number, decimals: number): number
parseDecimal(text: string): number | null         // « 1 200,5 », « .5 », « 12.5 » ; vide, négatif ou autre : null
// format.ts : milliers U+202F, avant l'unité U+00A0, virgule, moins U+2212
fmt(x: number, maxDecimals = 0): string           // '1 961', '1,52', '−120' ; zéros de fin retirés
fmtKcal(x: number | null): string                 // '1 961 kcal', '? kcal'
fmtGrams(x: number | null, maxDecimals = 0): string                      plural(x: number, word: string): string    // s à partir de 2
headline(p: { budget: number | null; eaten: number; unknown: number; mode: 'remaining' | 'eaten' }):
  { prefix: 'au plus' | 'au moins' | ''; number: string; suffix: string }
  // reste : '1 328' 'kcal restantes' · 'au plus' '1 895' 'kcal restantes' · '120' 'de trop' ; mangé ou sans cible : '633' 'kcal mangées'
// day.ts : un jour est une chaîne 'AAAA-MM-JJ', un calcul de jours ne dépend jamais du changement d'heure
dayOf(date: Date): string        timeOf(date: Date): string        addDays(day: string, n: number): string
daysBetween(a: string, b: string): number        weekOf(day: string): string[]        monthGrid(month: string): string[][]
dayLong(day: string, today: string): string       // « mardi 22 décembre », avec l'année si elle change
dayTitle(day: string, today: string): string      // « Aujourd'hui », « Hier », « Demain », sinon dayLong
// meal.ts
mealAt(time: string): Meal                        // J6            MEAL_LABELS: Record<Meal, string>
// nutrition.ts
factor(q: Quantity & { basis: Basis }): number
lineAmounts(line: Values & Quantity & { basis: Basis }): Values          // pour une portion ; inconnu reste null
totals(lines: readonly (Values & Quantity & { basis: Basis })[], portions?: number): Totals   // = vue entry_total
// measure.ts
baseUnit(basis: Basis): Unit                      // g, ml ou pièce, amount 1
unitChoices(basis: Basis, units: readonly FoodUnit[], current?: Unit): Unit[]   // base puis mesures ; la mesure en cours y est toujours
quantityToAdd(basis: Basis, units: readonly FoodUnit[], last?: Quantity): Quantity   // A11
interface Counter { min: number; max: number; step(x: number, direction: 1 | -1): number | null }    // null : bouton grisé
counterOf(unit: Unit): Counter    PORTIONS: Counter        // J12, J3 : <Stepper {...counterOf(unit)} … />
changeUnit(q: Quantity, to: Unit): Quantity       // garde le poids, même au-delà du maximum
fmtQuantity(q: Quantity, basis: Basis): string    // '150 g', '2 × œuf sans coquille · 100 g', '1 pièce'
spokenLine(name: string, q: Quantity, basis: Basis, kcal: number | null): string   // « Riz blanc, 150 grammes, 233 kilocalories »
// entryName.ts
entryName(name: string, lineNames: readonly string[]): string            // J8 ; ni nom ni ligne : 'Repas en attente'
// targets.ts
link(target: Target, field: keyof Target, value: number): Target         // C1
excess(target: Target): { kcal: number; protein: number; fat: number } | null    // C2, arrondis au-dessus
withinBounds(target: Target): boolean             TARGET_LIMITS            // C3 : <NumberField {...TARGET_LIMITS.kcal} … />
carbsFor(kcal: number, protein: number, fat: number): number             // C5
// search.ts : portage exact de recherche.mjs (A8)
prepare<T extends Searchable>(item: T): Prepared<T>       // découpe une fois ; un index est un tableau de Prepared
search<T extends Searchable>(query: string, index: readonly Prepared<T>[], limit = 20): Hit<T>[]    // Hit : { item, key, close }
stateOf(label: string): 'cru' | 'cuit' | null     fold(text: string): string    // sans accents ni casse
// quality.ts : portage exact de controles.py, mêmes textes
readValue(raw: string | null | undefined): { value: number | null; flag: string | null }     // forme imprévue : lève
computedEnergy(v: …): number | null               check(v: …): string[]
```

### 3.2 `src/db/`, requêtes

Chaque fonction prend un `Db` en premier et rend des lignes typées par `src/core/types.ts`. Une écriture à plusieurs requêtes
passe par `tx`. Les totaux viennent des vues.

```ts
// journal.ts
interface LineView extends EntryLine { amounts: Values }                 // pour une portion
interface EntryView { entry: Entry; title: string; lines: LineView[]; total: EntryTotal }
interface DayView { day: string; total: DayTotal | null; entries: EntryView[] }          // triées par repas, heure, id (J9)
dayView(db, day): Promise<DayView>                entryView(db, entryId): Promise<EntryView | null>
createEntry(db, { day, time, meal?, name?, portions?, needs_review?, photo_file? }): Promise<number>    // repas déduit (J6)
addFood(db, entryId, foodId, q: Quantity, origin?: LineOrigin): Promise<number>          // D3 : valeurs de food_current
setEntry(db, entryId, { name?, day?, time?, meal?, portions? }): Promise<void>           // J7, J3, J4
setQuantity(db, lineId, q: Quantity): Promise<void>                      changeFood(db, lineId, foodId): Promise<void>    // J13
removeLine(db, lineId): Promise<Snapshot>         removeEntry(db, entryId): Promise<Snapshot>         restore(db, s: Snapshot): Promise<void>
copyEntries(db, entryIds: readonly number[], to: { day: string; time?: string }): Promise<{ created: number[]; pending: number }>  // J16
copyDay(db, from: string, to: string): même résultat                      removeEntries(db, ids: readonly number[]): Promise<void>
// foods.ts
foodItems(db): Promise<FoodItem[]>                recentFoodIds(db, limit = 20): Promise<number[]>          // A10
quantitiesToAdd(db, foodIds: readonly number[]): Promise<Map<number, Quantity>>         // A11
foodById(db, id): Promise<{ food: Food; units: FoodUnit[] } | null>
createFood(db, input: FoodInput): Promise<number>        updateFood(db, id, input: FoodInput): Promise<void>        deleteFood(db, id): Promise<void>     // A12
// targets.ts
interface TargetPeriod extends Target { from_day; setup_id; setup_name; sport_mode; delta; rollover_cap }
interface DayBudget extends Target { base: number; sport: number; report: number }       // kcal = base + sport + report ; carbs selon C5
targetOn(db, day): Promise<TargetPeriod | null>   budgetOn(db, day): Promise<DayBudget | null>
saveTargets(db, target: Target, today: string): Promise<void>            // C4
// state.ts : table app_state
readState<T>(db, key: string): Promise<T | undefined>        writeState(db, key, value: unknown): Promise<void>       clearState(db, key): Promise<void>
// reference.ts : A7
readReference(ref: Db): Promise<Reference>        applyReference(db, reference: Reference): Promise<void>        referenceVersion(db): Promise<string | undefined>
```

Clés d'`app_state` : `display` `{ mode }`, `ciqual.version`, `draft.search`, `draft.food`, `draft.recipe`, `draft.estimator`, `body`,
`week`, `ai.model`, `export.last`, `weight.goal`, `recalc.later`, `estimator`, `entry.from_recipe`.

`public/ciqual.sqlite`, écrit par `scripts/import-ciqual.ts` :

```sql
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;    -- 'version' : change dès que le contenu change
CREATE TABLE food (code TEXT PRIMARY KEY, name TEXT NOT NULL, food_group TEXT, food_subgroup TEXT,
                   kcal REAL, protein REAL, carbs REAL, fat REAL, fiber REAL, sugars REAL, salt REAL) STRICT;
CREATE TABLE food_unit (code TEXT NOT NULL, label TEXT NOT NULL, kind TEXT NOT NULL, amount REAL NOT NULL,
                        position INTEGER NOT NULL, PRIMARY KEY (code, label)) STRICT;
```

### 3.3 `src/db/web.ts` et `src/db/worker.ts`, moteur de l'appli

```ts
type StorageKind = 'opfs' | 'indexeddb'
class AlreadyOpenError extends Error {}           // une autre fenêtre tient la base
interface WebDatabase {
  db: Db; storage: StorageKind
  openBytes(bytes: Uint8Array): Promise<Db>       // base provisoire en mémoire : ciqual.sqlite, import (D7)
}
openWeb(options?: { storage?: StorageKind; onLost?: () => void }): Promise<WebDatabase>       // OPFS d'abord, repli IndexedDB seul
```

Les deux moteurs passent par `serialize()`. En repli, une écriture ne se termine qu'une fois la copie dans IndexedDB faite.
Une seule fenêtre : verrou `navigator.locks`, avant d'ouvrir. `localStorage['kcal.storage']` retient où la base est née : elle y reste,
et une panne d'OPFS donne une erreur, pas une base vide. Un essai y écrit `'indexeddb'` pour forcer le repli. `onLost` : au retour au
premier plan, le stockage ne répond plus ; l'appli se recharge.

`src/db/ciqual-version.ts`, écrit par l'import : `export const CIQUAL_VERSION = '…'`, la même valeur que `meta.version`. L'appli sait
ainsi sans rien télécharger s'il faut recopier la base (A7). `src/db/updateReference.ts` :
`updateReference(database: WebDatabase): Promise<boolean>` compare, lit `ciqual.sqlite` par `openBytes`, applique.

`src/main.tsx` appelle `boot(App)` de `src/boot/boot.tsx`, qui ouvre la base puis affiche `<App database={database} />`, ou l'écran
« déjà ouverte ailleurs », ou le panneau d'erreur.

### 3.4 `src/ui/`, écrans

```ts
// live.ts
useLive<T>(query: (db: Db) => Promise<T>, deps: readonly unknown[]): T | undefined   // relit après chaque écriture, garde l'ancien résultat en attendant
write<T>(job: (tx: Db) => Promise<T>): Promise<T>                        // transaction, puis relecture des écrans
// nav.ts (zustand) : l'adresse ne change jamais, history.pushState à chaque écran ou feuille, geste retour = back()
type Tab = 'home' | 'progress' | 'settings'
type Screen = { name: 'entry'; entryId: number; lineId?: number } | { name: 'food'; foodId?: number; seedName?: string } | { name: 'targets' } | …
type Sheet = { name: 'add'; entryId?: number; replaceLineId?: number } | { name: 'calendar'; day; pick } | { name: 'confirm'; title; text?; action; run }
           | { name: 'menu'; title; actions } | …
push(screen)   back()   openSheet(sheet)   closeSheet()   goTab(tab)   setDay(day)
// toast.ts
toast(text: string, undo?: () => Promise<void>)                          // 5 s, « Annuler »
// foods.ts : index de recherche en mémoire, chargé une fois, tenu à jour après chaque écriture d'aliment
useFoods(): readonly Prepared<FoodItem>[] | undefined        writeFoods<T>(job): Promise<T>   // write, puis recharge l'index
useFoodsNote(): string                                                   // à montrer tant que useFoods() ne rend rien
// drafts.ts (D4) : une clé par écran ou feuille, gardée à chaque frappe, effacée quand il se ferme
useDraft<T>(key: `draft.${string}`, initial: T): [T, (value: T) => void]
```

`write` qui échoue montre le panneau d'erreur (texte à copier, partie 16) et relance l'erreur. `nav.ts` tient `day` (jour affiché) et
`today` ; au retour au premier plan, si la date a changé, `day` passe à aujourd'hui (D5).

Un écran = un fichier `src/ui/screens/Nom.tsx` et son `Nom.module.css`. Un composant partagé = `src/ui/kit/Nom.tsx`.
Un nouvel écran s'ajoute dans `nav.ts` (type), `App.tsx` (fichier) et `errors.ts` (nom dit dans l'erreur) ; un nouvel onglet, dans
`TABS` et `PAGES` d'`App.tsx`.

## 4. Guide des écrans

**Ton** : tutoiement, phrases courtes, aucun jugement, aucun rouge nulle part. Les textes entre « » du PRD sont repris à
l'identique, apostrophe droite comprise.

**Couleurs**, variables de `src/ui/theme.css`, thème suivi d'iOS :

| Variable | Clair | Sombre | Usage |
|---|---|---|---|
| `--bg` | `#f4f4f5` | `#09090b` | Fond |
| `--card` | `#ffffff` | `#18181b` | Cartes, feuilles |
| `--fill` | `#e9e9ec` | `#27272a` | Champs, pistes, boutons secondaires |
| `--line` | `#e4e4e7` | `#2e2e33` | Filets |
| `--text` / `--text-2` | `#09090b` / `#52525b` | `#fafafa` / `#a1a1aa` | Texte, texte secondaire : rien de plus pâle |
| `--accent` / `--on-accent` | `#ff6b00` / `#09090b` | idem | Bouton principal, anneau. Jamais du texte orange |
| `--protein` `--carbs` `--fat` | `#ff6b00` `#10b981` `#fbbf24` | idem | Barres et points seulement |

**Mesures** : marges de page 16, cartes à coins de 20, feuilles à coins de 24, cibles tactiles de 44 au moins, champs à 16 px
au moins. `font: -apple-system-body` à la racine puis des tailles en `rem` : l'écran tient à 200 % de taille de texte. Chiffres
`tabular-nums`. Grand chiffre de l'accueil : 4 rem, gras.

**Gestes** : feuille qui monte et écran qui glisse, 280 ms, `cubic-bezier(.32,.72,0,1)` ; rien si `prefers-reduced-motion`.
Appui long 450 ms. Balayage d'une ligne vers la gauche : « Supprimer ». Chaque action cachée a son bouton « Plus » (⋯).
Le clavier s'ouvre dans le geste : `flushSync` puis `focus()` dans le même gestionnaire. La barre du bas de la feuille suit le
clavier par `visualViewport`.

**Voix** : tout bouton a un nom lisible. Noms attendus par les essais :

| Élément | Rôle et nom |
|---|---|
| Bouton + de l'accueil | bouton « Ajouter » |
| Champ de recherche | champ « Chercher un aliment » |
| + d'un résultat | bouton « Ajouter {nom} » |
| Ligne d'un résultat | bouton dont le nom commence par le nom de l'aliment |
| Bas de la feuille | texte « 3 aliments · 396 kcal », bouton « Terminé » |
| Grand chiffre | bouton, « 1 328 kcal restantes » ; addition : bouton « 1 961 − 633 » |
| Carte du journal | bouton dont le nom commence par le nom de l'entrée |
| Titre du jour | bouton « Aujourd'hui » (ou le jour), ouvre le calendrier |
| Jour du bandeau | bouton « jeudi 24 décembre » |
| Compteur de portions | champ « Portions », boutons « Moins » et « Plus » |
| Quantité | champ « Quantité », boutons « Moins » et « Plus », mesures en boutons radio |
| ⋯ d'une rangée ou d'un écran | bouton « Plus : {titre} » ; un essai qui vise le « Plus » d'un compteur met `exact: true` |
| Retour | bouton « Retour » |

## 5. Essais dans le navigateur

`e2e/*.spec.ts` (Chromium) et `e2e/*.webkit.spec.ts` (affichage) ouvrent l'appli construite. `plateforme.spec.ts` ouvre le banc et
`kit.spec.ts` la galerie, servis par Vite sur `E2E_PORT` + 2000, dans les deux moteurs ; rien d'eux n'est publié. 390 × 844. Un essai
cite sa règle dans son titre. Pas de trace en local, elle coûte un quart du temps : relance l'essai à comprendre avec `--trace on`.
`e2e/app.ts` porte les gestes communs :

```ts
openApp(page, { now?: string; seed?: (db: Db) => Promise<void>; storage?: StorageKind }): Promise<void>
capture(page, nom): Promise<void>                 // .captures/<nom>-clair.png et -sombre.png
addFood(page, recherche, nom): Promise<void>
```

`now` règle l'heure de la page par `page.clock`. `seed` prépare une base dans Node avec les vraies requêtes de `src/db/`, puis la dépose
dans IndexedDB avant l'ouverture : l'appli démarre en repli avec ces données, sans porte dérobée dans son code. Un essai qui vérifie
un geste passe par l'écran ; `seed` ne sert qu'à planter le décor. Aucun essai n'appelle le vrai réseau : les API sont simulées par
`page.route`.

## 6. À surveiller

Ce que le PRD ne détaille pas et qui gênerait le plus à l'usage. Chaque point a un essai chez celui qui tient le code.

1. L'appli fermée au milieu d'un geste ou d'une écriture : rien de perdu, aucune entrée à moitié écrite (plateforme, dépôts).
2. Les doubles touchers et les touchers rapides : « Copier d'hier », « Enregistrer » et « Annuler » n'agissent qu'une fois (écrans).
3. Les saisies d'iOS : espace finale, majuscule automatique, « , » ou « . », champ vidé puis quitté (calculs, écrans).
4. Les noms très longs de Ciqual et la taille de texte à 200 % : rien ne sort de l'écran ni ne se recouvre (écrans).
5. Le changement d'heure, minuit et le 31 décembre : aucun jour sauté ni doublé (calculs, plateforme).

## 7. Étapes

Chaque étape : emplacements et contrats posés d'abord, un agent par écran ou module, essais d'abord, puis assemblage, essai de
l'étape entière, `npm run regles`, `npm run verif`, captures regardées, `PROGRESS.md`, commit. Une seule relecture d'ensemble et une seule
passe de recette, à la fin.

- [x] **1a** Calculs · Recherche · Ciqual · Dépôts · Plateforme · Kit d'écran
- [x] **1b** Accueil · Ajouter et Aliment · Entrée · Cibles
- [x] **2** Export, import, réglages, installation, mises à jour, publication
- [x] **3** Codes-barres, Open Food Facts, corrections, file des produits
- [x] **4** Clé, phrase, photo, file d'attente, étiquette, correction
- [x] **5** Setups, estimation
- [x] **6** Recettes, favoris, copier vers
- [x] **7** Pack de 50 000 produits, recherche dans le pack
- [x] **8** Poids, progrès, report
- [x] **9** Au plus près de Cal AI : visuels et fonctions (`visuel.md`)
- [x] **10** Revue de l'utilisateur (`revue.md`)
- [x] **Recette finale** sur PC, par des testeurs neufs (`recette.md`)
- [ ] **Recette finale** de la partie 17, par l'utilisateur, sur son iPhone
