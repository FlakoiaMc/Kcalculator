import { BODY_LIMITS, estimate, type EstimateInput } from './estimate.ts';
import { roundTo } from './numbers.ts';

/** Les crans de C14. */
const STEPS = [['proteinPerKg', 0.1], ['fatPerKg', 0.05]] as const;

/**
 * Un corps lourd en sèche : les grammes conseillés par kilo dépassent parfois les calories (C2), et la cible ne se prend pas
 * (C16). Les protéines baissent cran par cran jusqu'à tenir, puis les lipides, sans sortir des bornes de C14.
 */
export function fitMacros(input: EstimateInput): EstimateInput {
  let fitted = input;
  for (const [key, step] of STEPS)
    while (estimate(fitted).excess > 0 && fitted[key] > BODY_LIMITS[key].min)
      fitted = { ...fitted, [key]: Math.max(BODY_LIMITS[key].min, roundTo(fitted[key] - step, 2)) };
  return fitted;
}
