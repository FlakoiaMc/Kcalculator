/** Les deux tables qui rendent la bibliothèque lisible (R9), et la forme de public/recettes.json, qui les porte jusqu'à l'appli. */
import { type FodmapRule, type Ingredient, type Kind, KINDS, type Seasons, type Swap } from '../core/dish.ts';
import { measureWord } from './measure.ts';

/** Une ligne de data/recettes.csv. */
export interface RecipeRow {
  id: string;
  title: string;
  portions: number;
  minutes: number | null;
  kind: Kind;
}

/** Écrit par « npm run recettes », lu tel quel par l'appli. */
export interface RecipeTables {
  ingredients: readonly Ingredient[];
  recipes: readonly RecipeRow[];
  seasons: Seasons;
  fodmap: readonly FodmapRule[];
  swaps: readonly Swap[];
}

export const INGREDIENT_COLUMNS = 'cle;nom;base;cru;servi;ml;piece;mesures;placard;saison;fodmap';
export const RECIPE_COLUMNS = 'id;titre;portions;minutes;genre';

/** Lit une cellule, ou lève la raison de son refus. */
type Cell = <T>(column: string, read: (text: string) => T | undefined, why?: string) => T;

/** Une ligne vide ou un commentaire « # » se saute. Toutes les lignes fautives se disent à la fois : on corrige en une passe. */
function readTable<T>(file: string, columns: string, csv: string, readRow: (cell: Cell) => T, keyOf: (row: T) => string): T[] {
  const [header, ...lines] = csv.split(/\r?\n/);
  if (header !== columns) throw new Error(`${file} : en-tête « ${columns} » attendu, « ${header} » lu`);
  const names = columns.split(';');
  const errors: string[] = [];
  const seen = new Map<string, number>();
  const rows: T[] = [];
  for (const [i, line] of lines.entries()) {
    if (line.trim() === '' || line.startsWith('#')) continue;
    try {
      const cells = line.split(';').map((text) => text.trim());
      if (cells.length !== names.length) throw new Error(`${cells.length} colonnes au lieu de ${names.length}`);
      const row = readRow((column, read, why = '') => {
        const text = cells[names.indexOf(column)]!;
        const value = read(text);
        if (value === undefined) throw new Error(text === '' ? `${column} vide` : `${column} « ${text} »${why && ` : ${why}`}`);
        return value;
      });
      const key = keyOf(row);
      const first = seen.get(key);
      if (first) throw new Error(`${key} est déjà ligne ${first}`);
      seen.set(key, i + 2);
      rows.push(row);
    } catch (error) {
      errors.push(`${file}, ligne ${i + 2} : ${(error as Error).message}`);
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
  return rows;
}

const filled = (text: string) => text || undefined;
const optional = (text: string) => text || null;
const digits = (text: string) => (/^\d+$/.test(text) ? text : undefined);
const positive = (text: string) => (/^\d+(\.\d+)?$/.test(text) && Number(text) > 0 ? Number(text) : undefined);
const optionalWeight = (text: string) => (text === '' ? null : positive(text));
const whole = (text: string) => (Number.isInteger(positive(text)) ? Number(text) : undefined);

/** « bulb=50, tin=400 », sous le mot que `gramsOf` cherche. */
function measures(text: string): Record<string, number> | undefined {
  const pairs = text.split(',').filter((pair) => pair.trim() !== '').map((pair) => pair.trim().split('='));
  if (pairs.some(([word, grams = '']) => !word || positive(grams) === undefined)) return undefined;
  return Object.fromEntries(pairs.map(([word, grams]) => [measureWord(word!), Number(grams)]));
}

export function readIngredients(csv: string, file = 'ingredients.csv'): Ingredient[] {
  const readRow = (cell: Cell): Ingredient => ({
    key: cell('cle', (text) => (text === text.toLowerCase() ? filled(text) : undefined), 'en minuscules'),
    name: cell('nom', filled),
    base: cell('base', filled),
    raw: cell('cru', digits, 'un code Ciqual'),
    served: cell('servi', digits, 'un code Ciqual'),
    ml: cell('ml', optionalWeight, 'un nombre, avec un point'),
    piece: cell('piece', optionalWeight, 'un nombre, avec un point'),
    measures: cell('mesures', measures, '« mot=grammes », séparés d’une virgule'),
    cupboard: cell('placard', (text) => ({ 0: false, 1: true })[text], '0 ou 1'),
    season: cell('saison', optional),
    fodmap: cell('fodmap', optional),
  });
  return readTable(file, INGREDIENT_COLUMNS, csv, readRow, ({ key }) => key);
}

export function readRecipes(csv: string, file = 'recettes.csv'): RecipeRow[] {
  const readRow = (cell: Cell): RecipeRow => ({
    id: cell('id', digits, 'le numéro de TheMealDB'),
    title: cell('titre', filled),
    portions: cell('portions', whole, 'un entier'),
    minutes: cell('minutes', (text) => (text === '' ? null : whole(text)), 'un entier, ou vide'),
    kind: cell('genre', (text) => KINDS.find((kind) => kind === text), KINDS.join(', ')),
  });
  return readTable(file, RECIPE_COLUMNS, csv, readRow, ({ id }) => id);
}
