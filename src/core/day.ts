/**
 * Un jour est une chaîne 'AAAA-MM-JJ'. `new Date('AAAA-MM-JJ')` le lit en UTC, où tous les jours durent 24 h :
 * les calculs ci-dessous ne voient jamais le changement d'heure.
 */
const DAY_MS = 86_400_000;
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

const two = (n: number) => String(n).padStart(2, '0');

/** Le jour de l'iPhone à cet instant (D5). */
export function dayOf(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** L'heure de l'iPhone à cet instant, 'HH:MM'. */
export function timeOf(date: Date): string {
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Jours de `a` à `b` ; négatif si `b` vient avant. */
export function daysBetween(a: string, b: string): number {
  return (Date.parse(b) - Date.parse(a)) / DAY_MS;
}

/** Les sept jours de sa semaine, du lundi au dimanche. */
export function weekOf(day: string): string[] {
  const sinceMonday = (new Date(day).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(day, i - sinceMonday));
}

/** Les semaines entières qui couvrent un mois 'AAAA-MM' : de quatre à six. */
export function monthGrid(month: string): string[][] {
  const weeks: string[][] = [];
  let monday = weekOf(`${month}-01`)[0]!;
  while (monday.slice(0, 7) <= month) {
    weeks.push(weekOf(monday));
    monday = addDays(monday, 7);
  }
  return weeks;
}

/** « mardi 22 décembre », avec l'année si ce n'est pas celle d'aujourd'hui. */
export function dayLong(day: string, today: string): string {
  const date = new Date(day);
  const year = day.slice(0, 4);
  const n = date.getUTCDate();
  const text = `${WEEKDAYS[date.getUTCDay()]} ${n === 1 ? '1er' : n} ${MONTHS[date.getUTCMonth()]}`;
  return year === today.slice(0, 4) ? text : `${text} ${year}`;
}

export function dayTitle(day: string, today: string): string {
  const near: Record<number, string> = { [-1]: 'Hier', 0: "Aujourd'hui", 1: 'Demain' };
  return near[daysBetween(today, day)] ?? dayLong(day, today);
}
