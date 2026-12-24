import { type Basis, NUTRIENTS, type Quantity, type Totals, type Values } from './types.ts';

type Line = Values & Quantity & { basis: Basis };

/** Combien de fois compter les valeurs de la fiche : 150 g d'une fiche pour 100 g font 1,5 (partie 7). */
export function factor(q: Quantity & { basis: Basis }): number {
  return (q.quantity * q.unit_amount) / (q.basis === 'piece' ? 1 : 100);
}

/** Ce qu'apporte une ligne, pour une portion de l'entrée. L'inconnu reste null. */
export function lineAmounts(line: Line): Values {
  const times = factor(line);
  const amounts = {} as Values;
  for (const n of NUTRIENTS) {
    const value = line[n];
    amounts[n] = value === null ? null : times * value;
  }
  return amounts;
}

/** Le total d'une entrée et ce qu'il ignore, sans arrondi (J2, J19). Même calcul que la vue entry_total. */
export function totals(lines: readonly Line[], portions = 1): Totals {
  const amounts = lines.map(lineAmounts);
  const total = {} as Totals;
  for (const n of NUTRIENTS) {
    total[n] = portions * amounts.reduce((sum, line) => sum + (line[n] ?? 0), 0);
    total[`${n}_unknown`] = amounts.filter((line) => line[n] === null).length;
  }
  return total;
}
