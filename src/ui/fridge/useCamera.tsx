import { useRef, type ReactNode } from 'react';

/** L'appareil photo d'iOS derrière un bouton rond, ou tout de suite en arrivant (F1, I5). Le champ s'ouvre dans le geste, sinon iOS refuse. */
export function useCamera(onPhoto: (photo: File) => void): [input: ReactNode, open: () => void] {
  const file = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={file}
      type="file"
      accept="image/*"
      capture="environment"
      hidden
      onChange={({ target }) => {
        const [photo] = target.files!;
        target.value = ''; // la même photo peut se reprendre
        if (photo) onPhoto(photo);
      }}
    />
  );
  return [input, () => file.current!.click()];
}
