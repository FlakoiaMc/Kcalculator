import { useEffect, useState } from 'react';
import type { Section } from '../../core/types.ts';
import { sectionNow } from '../nav.ts';

/** La section du moment, qui suit l'horloge : à 11 h et à 17 h, écran ouvert ou appli rouverte (J34). */
export function useMoment(): Section {
  const [section, setSection] = useState(sectionNow);
  useEffect(() => {
    const look = () => setSection(sectionNow());
    const clock = setInterval(look, 30_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(clock);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  return section;
}
