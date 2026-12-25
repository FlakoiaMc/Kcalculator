import { fmt, plural } from '../../core/format.ts';
import { roundTo } from '../../core/numbers.ts';
import { gramsOf } from '../../core/portion.ts';
import type { Basis, Quantity } from '../../core/types.ts';
import { segments, shortName } from '../add/results.ts';

const STATE = /^(cru|cuit)e?s?$/;
/** Ce qui décrit l'aliment sans en changer. Tout autre mot en ferait un autre : un blanc n'est pas un œuf, une graine n'est pas une courge. */
const DETAIL =
  /^(chair|sans|avec|pelé|épluch|dénoyaut|émond|préemball|appertis|égoutt|surgel|déshydrat|frais|fra[iî]che|séch|sec|sèche|bouilli|saut|rôti|grill|poêl|brais|cuit|cru|poudre|feuille|tige|tubercule|racine|cerneau|élevage|nature|standard|tout|type|par ex|UHT|entier|en |aux? |à |non |pur |prêt|enrichi|iodé)/;

/** Le nom court d'un aliment dans un repas (J35) : « Aubergine cuite », « Tomate, concentré ». Le reste, « sans sel ajouté », passe derrière. */
export function lineName(name: string): [name: string, rest: string] {
  const [first, others] = shortName(name);
  const parts = segments(others).filter(Boolean);
  const state = parts.find((part) => STATE.test(part));
  const kind = parts[0] && !DETAIL.test(parts[0]) ? parts[0] : undefined;
  return [
    [first, kind && `, ${kind.replace(/ \(.*\)$/, '')}`, state && ` ${state}`].filter(Boolean).join(''),
    parts.filter((part) => part !== state && part !== kind).join(', '),
  ];
}

/** Ce que pèse une ligne, à l'unité (J2) ; sous 10 g, ce qu'il faut pour ne jamais s'écrire zéro. À la pièce, combien. */
export function weightText(line: Quantity & { basis: Basis }): string {
  const weight = gramsOf(line);
  if (weight === null) return `${fmt(line.quantity, 2)}\u00a0${plural(roundTo(line.quantity, 2), 'pièce')}`;
  if (weight < 0.005) return `<\u00a0${fmt(0.01, 2)}\u00a0${line.basis}`; // la goutte d'huile d'un plat presque tout en bœuf (J36)
  return `${fmt(weight, weight < 1 ? 2 : weight < 10 ? 1 : 0)}\u00a0${line.basis}`;
}
