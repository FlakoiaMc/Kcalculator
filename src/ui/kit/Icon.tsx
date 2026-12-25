import type { ReactNode } from 'react';

/** Icônes dessinées pour l'appli : grille de 24, trait de 1,9, bouts ronds. */
const dot = (cx: number, cy: number, r = 1.5) => <circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />;
/** Un pictogramme plein : au centre d'un anneau, il doit se lire à 24 px. */
const solid = (d: string) => <path d={d} fill="currentColor" stroke="none" fillRule="evenodd" />;
const STAR = 'm12 4 2.35 4.95 5.4.7-3.95 3.75.98 5.4L12 16.2l-4.78 2.6.98-5.4L4.25 9.65l5.4-.7Z';

const ICONS = {
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="m6.5 6.5 11 11m0-11-11 11" />,
  check: <path d="m5 12.8 4.4 4.4L19 7.6" />,
  back: <path d="M14.8 5 8 12l6.8 7" />,
  next: <path d="M9.2 5 16 12l-6.8 7" />,
  down: <path d="m5.5 9.2 6.5 6.6 6.5-6.6" />,
  more: (
    <>
      {dot(5.2, 12)}
      {dot(12, 12)}
      {dot(18.8, 12)}
    </>
  ),
  search: (
    <>
      <circle cx="10.6" cy="10.6" r="6.4" />
      <path d="m15.4 15.4 4.4 4.4" />
    </>
  ),
  copy: (
    <>
      <rect x="8.8" y="8.8" width="11" height="11" rx="3" />
      <path d="M5.6 15A2.4 2.4 0 0 1 4.2 13V7.2a3 3 0 0 1 3-3H13a2.4 2.4 0 0 1 2.1 1.4" />
    </>
  ),
  again: <path d="M19.4 12.4A7.4 7.4 0 1 1 17 6.6l2.2 2M19.4 4.4v4.3h-4.3" />,
  trash: (
    <path d="M4.6 7h14.8M9.4 7V5.6A1.6 1.6 0 0 1 11 4h2a1.6 1.6 0 0 1 1.6 1.6V7M6.6 7l.7 11a2.2 2.2 0 0 0 2.2 2h5a2.2 2.2 0 0 0 2.2-2l.7-11M10.3 11v5M13.7 11v5" />
  ),
  edit: <path d="m4.8 19.2 1-4.3L15.6 5a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8l-9.9 9.8ZM13.8 7l3.2 3.2" />,
  calendar: (
    <>
      <rect x="4.4" y="5.6" width="15.2" height="14" rx="3.2" />
      <path d="M4.4 10.2h15.2M8.6 3.8v3.4M15.4 3.8v3.4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="7.8" />
      <path d="M12 7.6V12l2.9 2" />
    </>
  ),
  // Onglets
  home: <path d="m4 11.4 8-7 8 7M6.2 9.6v7.6a2.6 2.6 0 0 0 2.6 2.6h6.4a2.6 2.6 0 0 0 2.6-2.6V9.6" />,
  progress: <path d="M4.4 19.6h15.2M5.2 14.8 9.8 10l3.6 3.2L19 6.4" />,
  settings: (
    <>
      <path d="M4.4 8h7.8M17.2 8h2.4M4.4 16h2.4M11.8 16h7.8" />
      <circle cx="14.7" cy="8" r="2.5" />
      <circle cx="9.3" cy="16" r="2.5" />
    </>
  ),
  // Sauvegarde et installation
  share: <path d="M12 14.6V3.8M8.4 7.2 12 3.6l3.6 3.6M8 10.6H7.2A2.6 2.6 0 0 0 4.6 13.2v4a2.6 2.6 0 0 0 2.6 2.6h9.6a2.6 2.6 0 0 0 2.6-2.6v-4a2.6 2.6 0 0 0-2.6-2.6H16" />,
  import: <path d="M12 4v10.6M8.4 11.2 12 14.8l3.6-3.6M4.6 15.4v1.8a2.6 2.6 0 0 0 2.6 2.6h9.6a2.6 2.6 0 0 0 2.6-2.6v-1.8" />,
  install: (
    <>
      <rect x="4.4" y="4.4" width="15.2" height="15.2" rx="4.2" />
      <path d="M12 8.6v6.8M8.6 12h6.8" />
    </>
  ),
  // Façons de noter
  barcode: (
    <path d="M4 8.2V6.8A2.8 2.8 0 0 1 6.8 4h1.4M15.8 4h1.4A2.8 2.8 0 0 1 20 6.8v1.4M20 15.8v1.4a2.8 2.8 0 0 1-2.8 2.8h-1.4M8.2 20H6.8A2.8 2.8 0 0 1 4 17.2v-1.4M8 8.6v6.8M10.7 8.6v6.8M13.3 8.6v6.8M16 8.6v6.8" />
  ),
  camera: (
    <>
      <path d="m8.4 6.6.9-1.5A1.8 1.8 0 0 1 10.9 4.2h2.2a1.8 1.8 0 0 1 1.6.9l.9 1.5h1.6a2.8 2.8 0 0 1 2.8 2.8v7.2a2.8 2.8 0 0 1-2.8 2.8H6.8A2.8 2.8 0 0 1 4 16.6V9.4a2.8 2.8 0 0 1 2.8-2.8Z" />
      <circle cx="12" cy="12.8" r="3.4" />
    </>
  ),
  gallery: (
    <>
      <rect x="4" y="4.6" width="16" height="14.8" rx="3.4" />
      <circle cx="9" cy="9.6" r="1.5" />
      <path d="m4.4 16.4 3.7-3.3a1.6 1.6 0 0 1 2.1 0l2.6 2.3 1.9-1.7a1.6 1.6 0 0 1 2.1 0l2.9 2.5" />
    </>
  ),
  label: (
    <>
      <rect x="6" y="3.8" width="12" height="16.4" rx="2.8" />
      <path d="M9.2 8h5.6M9.2 12h5.6M9.2 16h2.8" />
    </>
  ),
  spark: <path d="M12 4c.9 4.7 3.3 7.1 8 8-4.7.9-7.1 3.3-8 8-.9-4.7-3.3-7.1-8-8 4.7-.9 7.1-3.3 8-8Z" />,
  key: (
    <>
      <circle cx="8.2" cy="15.8" r="3.9" />
      <path d="M11 13 19.4 4.6M15.6 8.4l2.7 2.7" />
    </>
  ),
  warning: (
    <>
      <path d="M10.6 5.2a1.6 1.6 0 0 1 2.8 0l6.2 11.6a1.6 1.6 0 0 1-1.4 2.4H5.8a1.6 1.6 0 0 1-1.4-2.4ZM12 9.8v3.6" />
      {dot(12, 16.3, 1.1)}
    </>
  ),
  star: <path d={STAR} />,
  starred: <path d={STAR} fill="currentColor" />,
  recipe: <path d="M5 11h14v4.8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4ZM3.2 11h17.6M9.6 7.8c-1.1-1.3 1.1-2 0-3.6M14.4 7.8c-1.1-1.3 1.1-2 0-3.6" />,
  scale: (
    <>
      <rect x="4.4" y="4.8" width="15.2" height="14.4" rx="3.8" />
      <path d="M8.4 10.2a5 5 0 0 1 7.2 0M12 11.4l1.5-3" />
    </>
  ),
  fridge: (
    <>
      <rect x="6" y="3.4" width="12" height="17.2" rx="3" />
      <path d="M6 9.8h12M9 6.2v1.4M9 12.4v2.8" />
    </>
  ),
  people: (
    <>
      <circle cx="9.2" cy="8.4" r="3.1" />
      <path d="M3.6 18.8a5.6 5.6 0 0 1 11.2 0M15.6 5.8a3.1 3.1 0 0 1 0 5.4M17.4 14.2a5.6 5.6 0 0 1 3 4.6" />
    </>
  ),
  link: <path d="M9.4 14.6l5.2-5.2M10.8 7.2l1.5-1.5a4 4 0 0 1 5.7 5.7l-1.5 1.5M13.2 16.8l-1.5 1.5A4 4 0 0 1 6 12.6l1.5-1.5" />,
  // Les trois sections du jour : soleil levant, soleil, lune
  morning: <path d="M3.6 18.4h16.8M6.8 18.4a5.2 5.2 0 0 1 10.4 0M12 6.4v2.6M5 10.6l1.8 1.8M19 10.6l-1.8 1.8" />,
  noon: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M18.2 5.8l-1.4 1.4M7.2 16.8l-1.4 1.4" />
    </>
  ),
  evening: <path d="M19.4 14.4A7.8 7.8 0 1 1 9.6 4.6a6.2 6.2 0 0 0 9.8 9.8Z" />,
  // Pleins : calories, macros et autres nutriments
  flame: solid(
    'M12.6 2.6c.5 3-1 4.7-2.6 6.5-.5-.9-.8-1.5-.9-2.3C6.7 8.7 5 11.3 5 14.2c0 4 3.1 7.2 7 7.2s7-3.2 7-7.2c0-4.6-3.3-8.4-6.4-11.6Zm-.5 16.2c-1.8 0-3.1-1.3-3.1-3 0-1.9 1.5-2.9 2.7-4.7 1.7 1.6 3.4 3 3.4 4.9 0 1.6-1.3 2.8-3 2.8Z',
  ),
  protein: solid(
    'M14.3 3.2c3.7-.3 6.7 2.6 6.5 6.3-.2 3.9-3.5 6.7-7.3 6.6l-3-.1-2.2 2.2c.5 1.2-.1 2.5-1.3 2.8-.9.2-1.7-.3-2-1.1-.8-.3-1.3-1.1-1.1-2 .3-1.2 1.6-1.8 2.8-1.3L8 13.5l-.1-3c-.1-3.8 2.6-7 6.4-7.3Z',
  ),
  carbs: (
    <>
      <path d="M12 21.4V9" />
      {solid(
        'M12 2.3c1.7 1.7 1.7 3.9 0 5.6-1.7-1.7-1.7-3.9 0-5.6ZM11.2 12.3c-2.7.2-4.5-1.5-4.5-4.2 2.7-.1 4.5 1.5 4.5 4.2ZM12.8 12.3c0-2.7 1.8-4.3 4.5-4.2 0 2.7-1.8 4.4-4.5 4.2ZM11.2 17.5c-2.7.2-4.5-1.5-4.5-4.2 2.7-.1 4.5 1.5 4.5 4.2ZM12.8 17.5c0-2.7 1.8-4.3 4.5-4.2 0 2.7-1.8 4.4-4.5 4.2Z',
      )}
    </>
  ),
  fat: solid(
    'M12 2.4c2.2 0 3.3 1.9 3.8 4.3.6 2.6 2.9 4.4 2.9 8 0 3.9-3 6.9-6.7 6.9s-6.7-3-6.7-6.9c0-3.6 2.3-5.4 2.9-8C8.7 4.3 9.8 2.4 12 2.4Zm0 9.3a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z',
  ),
  fiber: solid(
    'M20.4 3.8c.5 9.6-3.6 15.3-10.6 14.8-1.3-.1-2.4-.5-3.3-1.1l-1.6 2.7a.9.9 0 0 1-1.5-.9C5.6 15 8.6 11.9 13 9.7c-4.2 1-7.2 3-9.1 5.8C2.6 8.8 9.6 3.9 20.4 3.8Z',
  ),
  sugars: solid('M12 2.8 19.8 7 12 11.2 4.2 7ZM3.6 8.6l7.6 4.1v8.4l-7.6-4.2Zm16.8 0-7.6 4.1v8.4l7.6-4.2Z'),
  salt: solid(
    'M8.3 6.6a3.7 3.7 0 0 1 7.4 0v.6H8.3Zm-.5 2h8.4l1.6 10.3a2.3 2.3 0 0 1-2.3 2.6h-7a2.3 2.3 0 0 1-2.3-2.6ZM10.6 4.7a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4Zm2.8 0a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4Z',
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

/** Muette pour VoiceOver : le bouton ou le texte voisin porte le nom. `size` en rem à côté d'un texte, en px dans un rond. */
export function Icon({ name, size = '1.3rem' }: { name: IconName; size?: string | number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flex: 'none' }}
    >
      {ICONS[name]}
    </svg>
  );
}
