import { grab, prepareReader, readCode } from './decode.ts';

/** Refusée, absente ou déjà prise : l'écran propose la photo et la saisie. */
export class CameraError extends Error {}

const EVERY = 150;
const MAX_SIDE = 1280;

/**
 * Montre la caméra arrière dans `video` et lit une image toutes les 150 ms (P1). `onCode` reçoit le code à chaque image
 * où il se voit. Rend de quoi l'arrêter. Lève CameraError.
 */
export async function openCamera(video: HTMLVideoElement, onCode: (code: string) => void): Promise<() => void> {
  const stream = await askCamera();
  let open = true;
  const stop = () => {
    open = false;
    for (const track of stream.getTracks()) track.stop();
    if (video.srcObject === stream) video.srcObject = null;
  };

  const canvas = document.createElement('canvas');
  const watch = async () => {
    while (open) {
      const start = performance.now();
      if (video.videoWidth) {
        const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
        const code = await readCode(grab(canvas, video, video.videoWidth * scale, video.videoHeight * scale));
        if (open && code) onCode(code);
      }
      await new Promise((next) => setTimeout(next, Math.max(0, EVERY - (performance.now() - start))));
    }
  };

  try {
    video.srcObject = stream;
    await Promise.all([video.play(), prepareReader()]);
  } catch (error) {
    stop();
    throw error;
  }
  void watch();
  return stop;
}

async function askCamera(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  } catch (error) {
    throw new CameraError(String(error)); // aussi quand mediaDevices manque : page servie sans https
  }
}
