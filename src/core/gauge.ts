import { round } from './numbers.ts';
import { SECTIONS, type Section } from './types.ts';

/** Un bloc de la jauge : mangé à une section, resté vide, ou de trop (J32). `guide` : le score (J25). */
export type Block = 'morning' | 'noon' | 'evening' | 'guide' | 'empty' | 'over';
/** Les calories mangées à chaque section. */
export type Eaten = Record<Section, number>;

export const BLOCKS = 20;
export const BLOCK_OF: Record<Section, Block> = { breakfast: 'morning', lunch: 'noon', dinner: 'evening' };

const fill = (n: number, block: Block): Block[] => Array.from({ length: n }, () => block);

/** Les vingt blocs du jour (J32). `budget` null : rien à viser, tout est vide. Reste et trop sont ceux du grand chiffre, à la calorie. */
export function dayBlocks(eaten: Eaten, budget: number | null): Block[] {
  const noted = SECTIONS.filter((section) => eaten[section] > 0);
  const total = SECTIONS.reduce((sum, section) => sum + eaten[section], 0);
  if (budget === null || !noted.length) return fill(BLOCKS, 'empty');
  const left = budget - round(total);
  const each = Math.max(budget, total) / BLOCKS;

  // Les blocs de couleur : un au moins par section notée, un de moins que la jauge s'il reste ou s'il manque quelque chose.
  const wanted = round((left < 0 ? budget : total) / each);
  const coloured = Math.max(noted.length, left === 0 ? BLOCKS : Math.min(wanted, BLOCKS - 1));

  const blocks: Block[] = [];
  let sum = 0;
  noted.forEach((section, i) => {
    sum += eaten[section];
    const after = noted.length - 1 - i;
    // La limite arrondie au plus proche, sans prendre leur bloc à celles d'après.
    const end = after ? Math.min(round(sum / each), coloured - after) : coloured;
    blocks.push(...fill(Math.max(end - blocks.length, 1), BLOCK_OF[section]));
  });
  return [...blocks, ...fill(BLOCKS - blocks.length, left < 0 ? 'over' : 'empty')];
}

/** Le score du jour, de 0 à 100, dans la même jauge (J25). null : pas de score. */
export function scoreBlocks(score: number | null): Block[] {
  const n = score ? Math.min(Math.max(round((score * BLOCKS) / 100), 1), score < 100 ? BLOCKS - 1 : BLOCKS) : 0;
  return [...fill(n, 'guide'), ...fill(BLOCKS - n, 'empty')];
}
