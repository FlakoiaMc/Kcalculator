/**
 * Lit les quatre fichiers XML de Ciqual (A1 à A4), par blocs comme test_recherche.py.
 * À la moindre surprise, tout s'arrête et l'erreur montre ce qui a été lu.
 */
import { type Family, familyOfCiqual } from '../../src/core/family.ts';
import { check, type Measured, readValue } from '../../src/core/quality.ts';
import { fold } from '../../src/core/search.ts';

export interface CiqualFood {
  code: string;
  name: string;
  group: string;
  subgroup: string | null;
  /** S17 */
  family: Family;
  values: Measured;
}

/** Le code de chaque valeur et ce que son libellé doit contenir (A2). Les cinq dernières ne servent qu'au contrôle (A6). */
const CONSTITUENTS: Record<keyof Measured, readonly [code: string, ...words: string[]]> = {
  kcal: ['328', '1169/2011', '(kcal/100 g)'],
  protein: ['25000', 'Protéines', 'Jones', '(g/100 g)'],
  carbs: ['31000', 'Glucides', '(g/100 g)'],
  fat: ['40000', 'Lipides', '(g/100 g)'],
  sugars: ['32000', 'Sucres', '(g/100 g)'],
  fiber: ['34100', 'Fibres', '(g/100 g)'],
  salt: ['10004', 'Sel', '(g/100 g)'],
  kj: ['327', '1169/2011', '(kJ/100 g)'],
  saturated: ['40302', 'AG saturés', '(g/100 g)'],
  alcohol: ['60000', 'Alcool', '(g/100 g)'],
  polyols: ['34000', 'Polyols', '(g/100 g)'],
  acids: ['65000', 'Acides organiques', '(g/100 g)'],
};
const FIELDS = new Map(Object.entries(CONSTITUENTS).map(([field, [code]]) => [code, field as keyof Measured]));

/** Mot du nom de sous-groupe → `food_subgroup`, qui change l'état proposé d'abord par la recherche (A4). */
const SUBGROUPS = [['tubercule', 'tubercules'], ['legumineuse', 'legumineuses'], ['oeuf', 'oeufs']] as const;

export function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unescape = (text: string) =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (entity, decimal, hexa, name) => {
    const char = name ? ENTITIES[name] : String.fromCodePoint(decimal ? Number(decimal) : parseInt(hexa, 16));
    if (!char) throw new Error(`entité inconnue : ${entity}`);
    return char;
  });

/** Les blocs <TAG>…</TAG>, sans analyseur XML strict : un « < 0,5 » non échappé n'arrête pas la lecture. */
export function* blocks(text: string, tag: string): Generator<Record<string, string>> {
  for (const [, block = ''] of text.matchAll(new RegExp(`<${tag}>(.*?)</${tag}>`, 'gs')))
    yield Object.fromEntries(
      [...block.matchAll(/<(\w+)[^>]*>(.*?)<\/\1>/gs)].map(([, name = '', value = '']) => [name, unescape(value).trim()]),
    );
}

function checkConstituents(xml: string, expected: number) {
  const labels = new Map([...blocks(xml, 'CONST')].map((c) => [c.const_code, c.const_nom_fr]));
  if (labels.size !== expected) throw new Error(`${labels.size} constituants lus au lieu de ${expected}`);
  for (const [code, ...words] of Object.values(CONSTITUENTS)) {
    const label = labels.get(code);
    if (!words.every((word) => label?.includes(word)))
      throw new Error(`constituant ${code} : « ${words.join(' », « ')} » attendus, « ${label} » lu`);
  }
}

function readSubgroups(xml: string): Map<string | undefined, string | null> {
  const subgroups = new Map(
    [...blocks(xml, 'ALIM_GRP')].map(({ alim_ssgrp_code, alim_ssgrp_nom_fr = '' }) => {
      const name = fold(alim_ssgrp_nom_fr);
      return [alim_ssgrp_code, SUBGROUPS.find(([word]) => name.includes(word))?.[1] ?? null];
    }),
  );
  for (const [, subgroup] of SUBGROUPS)
    if (![...subgroups.values()].includes(subgroup)) throw new Error(`aucun sous-groupe « ${subgroup} »`);
  return subgroups;
}

export function readCiqual(
  xml: Record<'foods' | 'groups' | 'constituents' | 'compositions', string>,
  expected = { foods: 3484, constituents: 74 },
): CiqualFood[] {
  checkConstituents(xml.constituents, expected.constituents);
  const subgroups = readSubgroups(xml.groups);

  const foods = new Map<string | undefined, CiqualFood>();
  for (const { alim_code: code, alim_nom_fr: name, alim_grp_code = '', alim_ssgrp_code = '', alim_ssssgrp_code = '' } of blocks(xml.foods, 'ALIM')) {
    const group = alim_grp_code.padStart(2, '0');
    const subgroup = subgroups.get(alim_ssgrp_code);
    if (!code || !name || !/^\d\d$/.test(group) || subgroup === undefined || foods.has(code))
      throw new Error(`aliment en double ou incomplet : code ${code}, nom « ${name} », groupe ${group}, sous-groupe ${alim_ssgrp_code}`);
    foods.set(code, { code, name, group, subgroup, family: familyOfCiqual(alim_ssgrp_code, alim_ssssgrp_code, name), values: {} });
  }
  if (foods.size !== expected.foods) throw new Error(`${foods.size} aliments lus au lieu de ${expected.foods}`);

  for (const { alim_code, const_code = '', teneur } of blocks(xml.compositions, 'COMPO')) {
    const field = FIELDS.get(const_code);
    if (!field) continue;
    const food = foods.get(alim_code);
    const place = `${food?.name} (${alim_code}), constituant ${const_code}`;
    if (!food || field in food.values) throw new Error(`${place} : aliment inconnu ou teneur en double`);
    try {
      food.values[field] = readValue(teneur).value;
    } catch (error) {
      throw new Error(`${place} : ${(error as Error).message}`);
    }
  }
  for (const { code, name, values } of foods.values())
    for (const [constituent, field] of FIELDS)
      if (!(field in values)) throw new Error(`${name} (${code}), constituant ${constituent} : aucune teneur`);
  return [...foods.values()];
}

/** A6. Ciqual range les polyols dans les glucides ; controles.py les attend à part. Les valeurs absentes se listent ailleurs. */
export function anomalies({ carbs, polyols, ...values }: Measured): string[] {
  const notes = check({ ...values, polyols, carbs: carbs == null ? null : carbs - (polyols ?? 0) });
  return notes.filter((note) => !note.endsWith(' absent'));
}
