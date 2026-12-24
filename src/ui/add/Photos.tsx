import { useState } from 'react';
import { needsKey } from '../ai.ts';
import { analysePhoto } from './analyse.ts';
import { PhotoButton } from './PhotoButton.tsx';

/** « Photo » et « Photothèque » (I5). `note` : ce qui est tapé dans le champ de recherche. */
export function Photos({ note = '' }: { note?: string }) {
  const [sending, setSending] = useState(false);
  const send = async (photo: File) => {
    setSending(true);
    await analysePhoto(photo, note);
    setSending(false);
  };
  const common = { allow: needsKey, disabled: sending, onPhoto: (photo: File) => void send(photo) };
  return (
    <>
      <PhotoButton camera icon="camera" {...common}>
        Photo
      </PhotoButton>
      <PhotoButton icon="gallery" {...common}>
        Photothèque
     </PhotoButton>
    </>
  );
}
