/** Les mesures de ménage de unites.csv, dans l'ordre du fichier (A5). */
import type { UnitKind } from '../../src/core/types.ts';

export interface CiqualUnit {
  code: string;
  label: string;
  kind: UnitKind;
  amount: number;
  position: number;
}

/** Les lignes sans code : l'aliment courant le plus proche. Choix expliqués dans doc/ciqual.md. */
const CLOSEST: Record<string, string> = {
  'tomate cerise': '20172',
  'c. à soupe de crème': '19402',
  'c. à soupe de sucre': '31016',
  "gousse d'ail": '11000',
  'c. à café de sucre': '31016',
  courgette: '20020',
  'morceau de sucre': '31016',
  'c. à soupe de confiture': '31006',
  'c. à soupe de farine': '9436',
  clémentine: '13024',
  'verre de vin, 12,5 cl': '5210',
  abricot: '13000',
  'tranche de pain de mie': '7200',
  biscotte: '7300',
  croissant: '7603',
  'pain au chocolat': '7730',
  'tranche de jambon cuit': '28900',
};

/** Les mots du contrat d'analyse : « 2 œufs » dit à l'IA devient 2 × la mesure 'piece' de l'œuf (I8). */
const KINDS: readonly (readonly [RegExp, UnitKind])[] = [
  [/^c\. à soupe/, 'cuillere_a_soupe'],
  [/^c\. à café/, 'cuillere_a_cafe'],
  [/^tranche/, 'tranche'],
  [/^verre/, 'verre'],
  [/^bol/, 'bol'],
  [/^poignée/, 'poignee'],
  // Ni une demie ni une assiette ne sont « une pièce » de l'aliment.
  [/^(½|⅕|assiette|portion)/, 'autre'],
];

const HEADER = 'unite,code_ciqual,grammes,origine';

export function readUnits(csv: string, codes: ReadonlySet<string>): CiqualUnit[] {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  if (header !== HEADER) throw new Error(`en-tête « ${HEADER} » attendu, « ${header} » lu`);
  return lines.map((line, position) => {
    const fields = [...line.matchAll(/(?:^|,)(?:"([^"]*)"|([^,]*))/g)].map(([, quoted, plain]) => quoted ?? plain ?? '');
    const [unit = '', known, grams] = fields;
    const label = unit.replace(/^1 /, '');
    const code = known || CLOSEST[label];
    const amount = Number(grams);
    if (!code || !codes.has(code) || !(amount > 0)) throw new Error(`mesure « ${line} » : code ${code}, poids ${amount}`);
    return { code, label, kind: KINDS.find(([start]) => start.test(label))?.[1] ?? 'piece', amount, position };
  });
}
