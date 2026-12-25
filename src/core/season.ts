/** La saison d'un plat (R18) et les fruits et légumes d'un mois (R7), d'après les mois de pleine saison en France. */
import type { Dish, Seasons } from './dish.ts';

/** Au-delà de neuf mois, un aliment est là presque toute l'année : il ne dit pas la saison. */
const MOST_OF_YEAR = 9;
/** La liste leur donne des mois, R18 ne les compte pas : l'ail et l'oignon sont de tous les plats, les agrumes aussi, en jus ou en zeste. */
const UNCOUNTED = new Set(['Ail', 'Oignon', 'Citron', 'Clémentine', 'Mandarine', 'Orange', 'Pamplemousse']);

/** Un fruit ou un légume frais du mois au moins, et aucun hors saison. */
export function inSeason(dish: Dish, month: number, seasons: Seasons): boolean {
  const fresh = dish.lines.flatMap(({ ingredient }) => {
    const name = ingredient?.season;
    const months = name && !UNCOUNTED.has(name) ? seasons[name] : undefined;
    return months ? [months] : [];
  });
  return fresh.every((months) => months.includes(month)) && fresh.some((months) => months.length <= MOST_OF_YEAR);
}

/** Les fruits et légumes du mois, dans l'ordre de la liste ; ceux de presque toute l'année en dernier. */
export function seasonal(month: number, seasons: Seasons): string[] {
  const names = Object.keys(seasons).filter((name) => seasons[name]!.includes(month));
  const always = (name: string) => seasons[name]!.length > MOST_OF_YEAR;
  return [...names.filter((name) => !always(name)), ...names.filter(always)];
}
