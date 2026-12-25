import { baseUnit, type Counter, counterOf, PORTIONS } from './measure.ts';
import { type Basis, type FoodUnit, NUTRIENTS, type Quantity, type Unit, type Values } from './types.ts';

type Weighed = Quantity & { basis: Basis };

/** Ce que pèse une ligne, 1 ml valant 1 g (A13). null : elle se compte à la pièce, sans poids. */
export const gramsOf = ({ quantity, unit_amount, basis }: Weighed): number | null => (basis === 'piece' ? null : quantity * unit_amount);

/** Le poids de plusieurs lignes ; null s'il en manque un, ou s'il n'y a pas de ligne (J3). */
export function sumGrams(lines: readonly Weighed[]): number | null {
  const all = lines.map(gramsOf);
  return all.length && !all.includes(null) ? all.reduce<number>((sum, grams) => sum + grams!, 0) : null;
}

/**
 * Ce que pèse une part (J3, J37) : la somme de ses lignes, moins ce que la cuisson lui a fait perdre. S'il n'en reste pas assez, un poids à moitié
 * tapé ou un ingrédient retiré, c'est leur somme.
 */
export function servedGrams(lines: readonly Weighed[], loss: number): number | null {
  const sum = sumGrams(lines);
  return sum === null || sum <= loss ? sum : sum - loss;
}

/** La base refuse zéro : un centième de gramme, le plus petit poids qui se voit (J12). */
const LEAST = 0.01;

/** Des grammes, au pas de J12, entre deux bornes. */
function grams(min: number, max: number): Counter {
  const { step } = counterOf(baseUnit('g'));
  return {
    min,
    max,
    step(x, direction) {
      const next = step(x, direction);
      return next !== null && (direction === 1 ? next <= max : next >= min) ? next : null;
    },
  };
}

/** « Ma part » en grammes, comme en parts : de 0,05 à 50 (J3). `weight` : ce qu'elle pèse, faite de `portions`. */
export const partCounter = (weight: number, portions: number): Counter => grams((weight / portions) * PORTIONS.min, (weight / portions) * PORTIONS.max);

/** « Pour 100 g », au plus 100 g (J36). */
export const PER_100 = grams(LEAST, 100);

/** Une ligne lue pour 100 g d'une part de `part` grammes (J36) : en grammes, et ce qu'elle apporte suit. L'inconnu reste null. */
export function per100<T extends Weighed & { amounts: Values }>(line: T, part: number): T {
  const ratio = 100 / part;
  const amounts = Object.fromEntries(NUTRIENTS.map((n) => [n, line.amounts[n] === null ? null : line.amounts[n] * ratio])) as Values;
  return { ...line, quantity: gramsOf(line)! * ratio, unit_label: 'g', unit_amount: 1, basis: 'g', amounts };
}

/** La mesure qui dit « une part » d'un plat (J4, P14) : la portion de son emballage, son paquet jusqu'à 500 g, ou la pièce. null : il se compte en grammes. */
export function servingUnit(units: readonly FoodUnit[]): Unit | null {
  const unit =
    units.find(({ label }) => label.startsWith('part')) ??
    units.find(({ label, amount }) => label.startsWith('paquet') && amount <= 500) ??
    units.find(({ kind }) => kind === 'piece');
  return unit ? { label: unit.label, amount: unit.amount } : null;
}

/**
 * « Pour 100 g » (J36) : une ligne passe à `asked` grammes pour 100 g de la part, et les autres se partagent ce qui reste dans leurs
 * proportions. Leur somme ne bouge pas. `part` : ce que pèse la part, qui n'est pas cette somme quand le plat a été pesé cuit (J37).
 * Rend les grammes de chaque ligne ; toutes ont un poids.
 */
export function rebalance(lines: readonly (Weighed & { id: number })[], part: number, id: number, asked: number): Map<number, number> {
  const weights = new Map(lines.map((line) => [line.id, gramsOf(line)!]));
  const sum = [...weights.values()].reduce((all, x) => all + x, 0);
  const old = weights.get(id)!;
  const others = weights.size - 1;
  const wanted = Math.min(Math.max((asked * part) / 100, LEAST), sum - others * LEAST);
  const ratio = (sum - wanted) / (sum - old);
  for (const [other, x] of weights) weights.set(other, other === id ? wanted : x * ratio);
  return weights;
}
