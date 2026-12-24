/**
 * Un doigt resté appuyé finit parfois par un clic, sur la feuille qui vient de s'ouvrir sous lui. Ce clic-là est avalé.
 * Au clavier (detail 0), un clic passe toujours.
 */
export function swallowClick(): void {
  const stop = new AbortController();
  const options = { capture: true, signal: stop.signal };
  window.addEventListener(
    'click',
    (event) => {
      if (!event.detail) return;
      event.preventDefault();
      event.stopPropagation();
      stop.abort();
    },
    options,
  );
  window.addEventListener('pointerdown', () => stop.abort(), options);
}
