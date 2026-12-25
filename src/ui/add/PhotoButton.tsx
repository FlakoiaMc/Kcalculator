import { useRef } from 'react';
import { Button, type IconName } from '../kit/index.ts';
import { Tile, type TileLook } from './Tile.tsx';

interface PhotoButtonProps {
  /** L'appareil photo tout de suite ; sinon, la photothèque. */
  camera?: boolean;
  tone?: 'primary' | 'secondary' | 'card';
  icon?: IconName;
  wide?: boolean;
  disabled?: boolean;
  /** Une tuile de la feuille d'ajout, au lieu d'un bouton. */
  tile?: TileLook;
  /** Avant d'ouvrir l'appareil : rend faux pour ne pas l'ouvrir. */
  allow: () => boolean;
  onPhoto: (photo: File) => void;
  children: string;
}

/** Un bouton qui ouvre l'appareil photo ou la photothèque d'iOS (I5). Le champ s'ouvre dans le geste, sinon iOS refuse. */
export function PhotoButton({ camera, tile, allow, onPhoto, children, ...button }: PhotoButtonProps) {
  const file = useRef<HTMLInputElement>(null);
  const open = () => allow() && file.current!.click();
  return (
    <>
      {tile ? (
        <Tile icon={button.icon ?? 'camera'} {...tile} {...(button.disabled && { disabled: true })} onPress={open}>
          {children}
        </Tile>
      ) : (
        <Button {...button} onPress={open}>
          {children}
        </Button>
      )}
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
