import { useEffect, useRef, useState, type RefObject } from 'react';
import { useOnline } from '../entry/online.ts';
import { photoCache } from '../photo/cache.ts';
import { keepImage, keptImage } from './store.ts';

/**
 * La première de ces adresses qui se charge (A19). undefined : pas encore ; null : aucune, le dessin la remplace, sans message.
 * Rendue comme « blob:…#adresse » : les octets gardés sur l'iPhone, et d'où ils viennent. À montrer avec decoding="sync" : déjà décodée,
 * elle se peint d'un coup ; « async » laisse un instant l'assiette vide. `seen` : false tant que sa place est hors de l'écran (useSeen).
 */
export function usePicture(addresses: readonly string[], seen = true): string | null | undefined {
  const wanted = addresses.join(' ');
  const online = useOnline();
  const [found, setFound] = useState<{ wanted: string; url: string | null }>();
  useEffect(() => {
    if (!wanted || !seen) return;
    let gone = false;
    let release = () => {};
    void (async () => {
      for (const address of wanted.split(' ')) {
        const taken = takePicture(address);
        release = taken.release;
        const url = await taken.url;
        if (gone) return;
        if (url) return setFound({ wanted, url });
        release();
        release = () => {};
      }
      setFound({ wanted, url: null });
    })();
    return () => {
      gone = true;
      release();
    };
  }, [wanted, seen, online]);
  if (!wanted) return null;
  return found?.wanted === wanted ? found.url : wanted.split(' ').map(takePicture.ready).find(Boolean);
}

/** Vrai dès que l'élément est à l'écran ou à un écran de là, et pour de bon : une longue liste ne charge que ce qu'on va voir. */
export function useSeen<T extends Element>(): [RefObject<T | null>, boolean] {
  const place = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    // Depuis ce qui défile : depuis la fenêtre, l'avance ne compterait pas.
    const [root, rootMargin] = [place.current!.closest('[data-scroll]'), '100% 0px'];
    const watching = new IntersectionObserver((entries) => entries.some(({ isIntersecting }) => isIntersecting) && setSeen(true), { root, rootMargin });
    watching.observe(place.current!);
    return () => watching.disconnect();
  }, []);
  return [place, seen];
}

const takePicture = photoCache(openPicture, (url) => !isMine(url) && URL.revokeObjectURL(url.split('#')[0]!), 120);

/** Une photo prise ici, déjà ouverte par usePhoto : rien à charger, rien à garder, et ce n'est pas à nous de la fermer. */
const isMine = (url: string) => url.startsWith('blob:') && !url.includes('#');

/** Celles qui n'ont rien donné, et quand : elles ne se redemandent pas à chaque affichage. */
const failed = new Map<string, number>();
const RETRY = 10 * 60_000;
if (typeof window !== 'undefined') window.addEventListener('online', () => failed.clear());

async function openPicture(address: string): Promise<string | null> {
  if (isMine(address)) return address;
  const kept = await keptImage(address).catch(() => undefined);
  const already = kept && (await show(kept, address));
  if (already) return already;
  if (!navigator.onLine || Date.now() - (failed.get(address) ?? -Infinity) < RETRY) return null;
  const image = await download(address);
  const url = image && (await show(image, address));
  if (url) void keepImage(address, image);
  else failed.set(address, Date.now());
  return url;
}

const download = (address: string): Promise<Blob | null> =>
  fetch(address)
    .then((answer) => (answer.ok ? answer.blob() : null))
    .catch(() => null);

/** Décodée avant d'être montrée : un fichier abîmé, null, ne laisse pas une image cassée. */
async function show(image: Blob, address: string): Promise<string | null> {
  const url = URL.createObjectURL(image);
  const probe = new Image();
  probe.src = url;
  try {
    await probe.decode();
    return `${url}#${address}`;
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}
