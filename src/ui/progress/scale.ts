export interface Scale {
  min: number;
  max: number;
  /** Les valeurs dites en face d'un filet. */
  ticks: readonly number[];
}

/** Le plus petit pas rond (1, 2 ou 5) qui coupe `range` en quatre au plus. */
function niceStep(range: number): number {
  const power = 10 ** Math.floor(Math.log10(range / 4));
  return [1, 2, 5, 10].map((n) => n * power).find((step) => range / step <= 4)!;
}

const steps = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step + 1e-9) + 1 }, (_, i) => from + i * step);

/** Part de zéro : la hauteur d'une barre est la quantité (S4). Une valeur inconnue (null) ne compte pas. */
export function kcalScale(values: readonly (number | null)[]): Scale {
  const top = Math.max(0, ...values.map((x) => x ?? 0)) || 1000;
  const step = Math.max(niceStep(top), 100);
  const max = Math.ceil(top / (step / 2)) * (step / 2);
  return { min: 0, max, ticks: steps(0, max, step) };
}

/** Entoure les valeurs sans partir de zéro : c'est l'écart qui se lit (S2). Au moins 2 kg de haut, pour ne pas grossir un rien. */
export function weightScale(values: readonly number[]): Scale {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = Math.max(niceStep(high - low || 1), 1);
  let min = Math.floor(low / step) * step;
  let max = Math.ceil(high / step) * step;
  if (min === low) min -= step;
  if (max === high) max += step;
  return { min, max, ticks: steps(min, max, step) };
}
