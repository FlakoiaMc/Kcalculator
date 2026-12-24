import { useEffect, useEffectEvent, useState, type RefObject } from 'react';
import { CameraError, openCamera } from '../../scan/camera.ts';
import { createGate } from '../../scan/gate.ts';
import { showError } from '../errors.ts';

type CameraState = 'off' | 'live' | 'denied';

/** La caméra tourne tant que `wanted` est vrai. `onCode` ne reçoit un code qu'une fois tant qu'il reste dans le cadre. */
export function useCamera(video: RefObject<HTMLVideoElement | null>, wanted: boolean, onCode: (code: string) => void): CameraState {
  const [state, setState] = useState<CameraState>('off');
  const [gate] = useState(createGate);
  const seen = useEffectEvent((code: string) => {
    if (gate.accepts(code, performance.now())) onCode(code);
  });

  useEffect(() => {
    if (!wanted) return;
    let stop: (() => void) | undefined;
    let left = false;
    openCamera(video.current!, (code) => !left && seen(code)).then(
      (close) => {
        if (left) return close();
        stop = close;
        gate.resume(performance.now());
        setState('live');
      },
      (error: unknown) => {
        if (left) return; // l'écran s'est fermé pendant l'ouverture : la vidéo coupée se plaint, sans conséquence
        if (error instanceof CameraError) setState('denied');
        else showError(error);
      },
    );
    return () => {
      left = true;
      stop?.();
      setState((now) => (now === 'live' ? 'off' : now)); // refusée, elle le reste tant qu'elle ne s'ouvre pas
    };
  }, [wanted]);
  return state;
}

/** Vrai tant que l'appli est devant : iOS coupe la caméra d'une appli cachée sans toujours la rendre. */
export function useVisible(): boolean {
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}
