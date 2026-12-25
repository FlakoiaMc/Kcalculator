import { useEffect, useState } from 'react';
import { loadPhoto } from '../../ai/photos.ts';
import { photoCache } from './cache.ts';

const takePhoto = photoCache(openPhoto, (url) => URL.revokeObjectURL(url));

/** Décodée une fois avant d'être montrée : un fichier abîmé ne laisse pas une image cassée. */
async function openPhoto(name: string): Promise<string | null> {
  const photo = await loadPhoto(name);
  if (!photo) return null;
  (await createImageBitmap(photo)).close();
  return URL.createObjectURL(photo);
}

/** Une photo prise ici (D12). undefined : pas encore lue. null : absente ou illisible ; le repas reste utilisable sans elle. */
export function usePhoto(name: string | null): string | null | undefined {
  const [found, setFound] = useState<{ name: string; url: string | null }>();
  useEffect(() => {
    if (!name) return;
    let gone = false;
    const { url, release } = takePhoto(name);
    void url.then((ready) => !gone && setFound({ name, url: ready }));
    return () => {
      gone = true;
      release();
    };
  }, [name]);
  return found?.name === name ? found?.url : name === null ? undefined : takePhoto.ready(name);
}
