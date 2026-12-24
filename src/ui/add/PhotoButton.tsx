import { useRef, type ReactNode } from 'react';
import { Button, type IconName } from '../kit/index.ts';

interface PhotoButtonProps {
  /** L'appareil photo tout de suite ; sinon, la photothèque. */
  camera?: boolean;
  tone?: 'primary' | 'secondary';
  icon?: IconName;
  wide?: boolean;
  disabled?: boolean;
  /** Avant d'ouvrir l'appareil : rend faux pour ne pas l'ouvrir. */
  allow: () => boolean;
  onPhoto: (photo: File) => void;
  children: ReactNode;
}

/** Un bouton qui ouvre l'appareil photo ou la photothèque d'iOS (I5). Le champ s'ouvre dans le geste, sinon iOS refuse. */
export function PhotoButton({ camera, allow, onPhoto, children, ...button }: PhotoButtonProps) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button {...button} onPress={() => allow() && file.current!.click()}>
        {children}
      </Button>
      <input
        ref={file}
        type="file"
        accept="image/*"
        {...(camera && { capture: 'environment' as const })}
        hidden
        onChange={({ target }) => {
          const [photo] = target.files!;
          target.value = ''; // la même photo peut se reprendre
          if (photo) onPhoto(photo);
        }}
      />
    </>
  );
}
