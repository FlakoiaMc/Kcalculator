export const meta = {
  name: 'chantier',
  description: 'Construire un morceau de la spec : un auteur par lot en parallèle, un assembleur, puis deux testeurs neufs au plus',
  whenToUse:
    'Implémenter une spec ou une version (V2, V3), ou corriger une série de défauts. args : { but, lots: [{ nom, fichiers: [chemins], mission }], raccord, testeurs: [{ nom, mission }], minutes, port } ; seuls but et lots sont obligatoires. minutes : le temps d’un lot, vingt par défaut. port : le premier port, 4210 par défaut, 4310 pour un second chantier en même temps. Mode d’emploi : CLAUDE.md, « Implémenter une spec ».',
  phases: [
    { title: 'Construire', detail: 'un auteur par lot, fichiers disjoints, essai d’abord' },
    { title: 'Assembler', detail: 'un seul agent raccorde les lots et joue les essais du chantier' },
    { title: 'Éprouver', detail: 'des testeurs neufs partent de la spec et prouvent chaque défaut' },
  ],
}

// L'orchestrateur garde pour lui le découpage, les fondations, les écrans à regarder, npm run verif et git.
if (!args?.lots?.length) throw new Error('args attendus : { but, lots: [{ nom, fichiers, mission }], raccord, testeurs }')
const { but, lots, raccord, testeurs = [], minutes = 20, port: premier = 4210 } = args

const total = lots.length + (raccord ? 1 : 0) + testeurs.length
if (total >= 10) throw new Error(`${total} agents : moins de dix par chantier. Fais des lots plus gros, ou deux chantiers de suite.`)
if (testeurs.length > 2) throw new Error('Deux testeurs au plus : au-delà, ils trouvent les mêmes défauts.')
const pris = lots.flatMap(({ nom, fichiers }) => fichiers.map((chemin) => ({ nom, chemin })))
for (const a of pris)
  for (const b of pris)
    if (a.nom !== b.nom && b.chemin.startsWith(a.chemin)) throw new Error(`${a.nom} et ${b.nom} écrivent tous deux dans ${a.chemin} : redécoupe.`)

/** À chacun le sien. npm run verif garde 4500. */
const port = (rang) => premier + 10 * rang

const commun = (nom, rang) => `KCalculator, une PWA de suivi calorique en français, pour iPhone. CLAUDE.md donne ses règles ; la spec est le PRD de plus haut numéro dans doc/specs/. Tu es un agent d'un chantier, pas son orchestrateur : tu fais ta mission, sans lancer d'agents.
But du chantier : ${but}

# Rythme
${minutes} minutes environ (date +%T en commençant). Au-delà, rends ce que tu as et dis ce qui manque. Va droit au code en cause ; src/ui/kit/index.ts montre les composants qui existent déjà.

# Outils
- Un module : node --test <fichier.test.ts>, une seconde.
- Un morceau : npm run essai -- ${port(rang)} <motif> joue types, tests Node, construction et e2e/<motif>*.spec.ts. Ce port est à toi, dist-${port(rang)} aussi. --rejouer s'en tient au navigateur, sans reconstruire ; -g J35 ne joue que les essais dont le nom le dit ; --webkit les joue dans le moteur d'iOS. Le fichier d'un autre casse la construction ? --seul <chemin>, une fois par fichier ou dossier à toi, les essaie dans une copie du dernier enregistrement.
- Jamais la suite entière : l'orchestrateur la joue une fois, à la fin.
- e2e/app.ts ouvre l'appli avec un décor, e2e/ecran.ts contrôle un écran (checkScreen), e2e/claude.ts, off.ts et codes.ts simulent le réseau. Aucun appel au vrai réseau.
- npm run planche -- <motif>, puis Read : regarde chaque écran que tu changes. Il a sa maquette (partie 6) ? npm run maquettes -- <motif> ${port(rang)} les compare : maquette, appli et écart côte à côte dans .captures/maquettes/ecarts/. Ses scènes vont dans e2e/maquettes-<ton lot>.spec.ts, avec openDay et shoot de e2e/maquette.ts.

# Partage
- D'autres agents travaillent dans ce dossier en même temps. Une erreur dans le fichier d'un autre n'est pas la tienne ; s'il casse la construction, attends une minute et recommence.
- Le PC est partagé : une commande longue à la fois, jamais plus de trois workers.
- Ni git (sauf diff, log et status), ni rm, ni npm install. Tes brouillons vont dans .cache/chantier/${nom}/.`

const auteur = ({ nom, fichiers, mission }, rang) => `${commun(nom, rang)}

# Ton lot : ${nom}
Toi seul écris ces fichiers et leurs essais : ${fichiers.join(', ')}. Un besoin ailleurs va dans « demandes », avec le texte exact du changement.
De la spec, lis les règles citées dans ta mission et la partie où elles sont, pas le document entier.
Essai d'abord : une règle, un essai vu rouge, le code le plus simple, l'essai vert. Le nom de l'essai commence par sa règle.
${mission}`

const assembleur = (rendus, rang) => `${commun('assembleur', rang)}

# Ta mission : raccorder les lots
Les auteurs ont fini, tu es seul à écrire. Traite leurs demandes, retire ce qui ne sert plus (code, styles, textes, essais), fais passer les essais de tout le chantier.
${raccord}

Ce que les auteurs rendent :
${JSON.stringify(rendus, null, 1)}`

const testeur = ({ nom, mission }, rang) => `${commun(nom, rang)}

# Ta mission : éprouver (${nom})
Tu n'as pas écrit cette appli. Pars de la spec et écris tes scénarios avant de lire src/. Cherche d'abord ce qui ferait le plus de mal : repas perdu, chiffre faux, écran bloqué, donnée qui sort du téléphone.
Un défaut se prouve par un essai rouge dans e2e/recette-${nom}.spec.ts, le seul fichier que tu écris. Ne corrige rien. Un goût n'est pas un défaut ; un écart noté dans PROGRESS.md non plus.
${mission}`

const liste = (description) => ({ type: 'array', items: { type: 'string' }, description })
const RENDU = {
  type: 'object',
  required: ['fait', 'essais', 'manque', 'demandes', 'ecarts', 'frictions'],
  properties: {
    fait: liste('Une ligne par règle ou par défaut traité'),
    essais: { type: 'string', description: 'Lesquels, combien passent, lesquels non et pourquoi' },
    manque: liste('Ce qui n’est pas fini ou pas vérifié'),
    demandes: liste('Changement voulu dans le fichier d’un autre : chemin et texte exact. Un bouton, un titre ou une région que tu renommes : l’ancien nom et le nouveau'),
    ecarts: liste('Règle, et son texte tel que l’appli se comporte vraiment, pour le PRD'),
    frictions: liste('Ce qui t’a fait perdre du temps et qu’un outil éviterait'),
  },
}
const EPREUVE = {
  type: 'object',
  required: ['verdict', 'defauts', 'couvert', 'pas_vu'],
  properties: {
    verdict: { type: 'string', description: 'En trois phrases : peut-on donner ce morceau à l’utilisateur ?' },
    defauts: {
      type: 'array',
      items: {
        type: 'object',
        required: ['gravite', 'regle', 'constat', 'essai', 'correction'],
        properties: {
          gravite: { type: 'string', enum: ['bloquant', 'important', 'mineur'] },
          regle: { type: 'string' },
          constat: { type: 'string', description: 'Les gestes, ce qui arrive, ce qui était attendu' },
          essai: { type: 'string', description: 'Le nom de l’essai rouge' },
          correction: { type: 'string', description: 'La plus simple, avec le fichier en cause' },
        },
      },
    },
    couvert: liste('Ce que tu as essayé et qui tient'),
    pas_vu: liste('Ce que tu n’as pas pu vérifier'),
  },
}

phase('Construire')
const travaux = await parallel(lots.map((lot, rang) => () => agent(auteur(lot, rang), { label: lot.nom, phase: 'Construire', schema: RENDU })))
const rendus = lots.map(({ nom }, rang) => ({ nom, ...travaux[rang] }))
const sansRendu = lots.filter((_, rang) => !travaux[rang]).map(({ nom }) => nom)
if (sansRendu.length) {
  // Assembler sans eux serait à refaire. Relancé avec resumeFromRunId, le chantier garde le travail rendu avant eux.
  log(`Sans rendu : ${sansRendu.join(', ')}. Le chantier s'arrête avant l'assemblage.`)
  return { rendus, sansRendu }
}

let assemblage = null
if (raccord) {
  phase('Assembler')
  assemblage = await agent(assembleur(rendus, lots.length), { label: 'assembleur', phase: 'Assembler', schema: RENDU })
}

let epreuves = []
if (testeurs.length) {
  phase('Éprouver')
  epreuves = await parallel(
    testeurs.map((qui, i) => () => agent(testeur(qui, lots.length + 1 + i), { label: `testeur ${qui.nom}`, phase: 'Éprouver', schema: EPREUVE })),
  )
  log(`Défauts prouvés : ${epreuves.filter(Boolean).flatMap(({ defauts }) => defauts ?? []).length}`)
}
return { rendus, sansRendu, assemblage, epreuves }
