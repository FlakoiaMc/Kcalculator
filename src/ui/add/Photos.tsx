import { useState } from 'react';
import { needsKey } from '../ai.ts';
import { analysePhoto } from './analyse.ts';
import { PhotoButton } from './PhotoButton.tsx';
import type { TileLook } from './Tile.tsx';

interface PhotoProps {
  /** Ce qui est tapé dans le champ de recherche. */
  note?: string;
  tile?: TileLook;
}

/** « Photo du plat » en tuile, « Photo » sous un texte ; et « Photothèque » (I5). */
export const Photo = (props: PhotoProps) => <Send camera {...props} />;
export const Gallery = (props: PhotoProps) => <Send {...props} />;

function Send({ camera = false, note = '', tile }: PhotoProps & { camera?: boolean }) {
  const [sending, setSending] = useState(false);
  const send = async (photo: File) => {
    setSending(true);
    await analysePhoto(photo, note);
    setSending(false);
  };
  return (
    <PhotoButton
      camera={camera}
      tone="card"
      icon={camera ? 'camera' : 'gallery'}
      {...(tile && { tile })}
      allow={needsKey}
      disabled={sending}
      onPhoto={(photo) => void send(photo)}
    >
      {!camera ? 'Photothèque' : tile ? 'Photo du plat' : 'Photo'}
    </PhotoButton>
  );
}
