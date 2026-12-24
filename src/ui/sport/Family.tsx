import { ACTIVITIES } from '../../core/activities.ts';
import styles from './Sport.module.css';

const DRAWINGS: Record<string, string> = {
  Cardio: '🏃', Natation: '🏊', Force: '🏋️', HIIT: '🔥', Combat: '🥊', Raquette: '🎾', Collectif: '⚽', Doux: '🧘', Outdoor: '⛰️', Danse: '💃',
};
/** À part dans leur famille : un vélo ne se reconnaît pas à un coureur. */
const OWN: [RegExp, string][] = [
  [/vélo|vtt|cyclisme|spinning/i, '🚴'],
  [/marche|randonnée/i, '🥾'],
  [/rameur/i, '🚣'],
  [/ski|snow/i, '⛷️'],
  [/surf/i, '🏄'],
  [/escalade/i, '🧗'],
];

/** Le dessin d'une séance, d'après son nom : une séance tapée à la main n'a plus que lui. Muet, le nom est à côté. */
export function Family({ name }: { name: string }) {
  const category = ACTIVITIES.find(({ label }) => label === name)?.category ?? '';
  const drawing = OWN.find(([words]) => words.test(name))?.[1] ?? DRAWINGS[category] ?? '🏅';
  return <span className={styles.family} data-emoji={drawing} aria-hidden="true" />;
}
