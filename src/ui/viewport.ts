/** Moins haut, ce n'est pas un clavier : une barre qui bouge, ou le reste d'un décalage d'iOS. */
const KEYBOARD_MIN = 100;

interface Region {
  top: number;
  bottom: number;
}

/** Ce que le clavier laisse voir de l'écran, en marges du haut et du bas. null : pas de clavier. */
export function visibleRegion({ full, height, offsetTop, scale }: {
  full: number;
  height: number;
  offsetTop: number;
  scale: number;
}): Region | null {
  if (scale > 1.01 || full - height < KEYBOARD_MIN) return null;
  return { top: offsetTop, bottom: full - height - offsetTop };
}

/**
 * iOS pose son clavier par-dessus la page sans la rétrécir. L'appli entière se cale donc sur ce qui reste visible :
 * barres du bas, feuilles et annonces se retrouvent au-dessus du clavier sans rien savoir de lui.
 */
export function followKeyboard(app: HTMLElement): () => void {
  const view = window.visualViewport;
  if (!view) return () => {};
  let last: Region | null = null;
  const update = () => {
    const region = visibleRegion({
      full: document.documentElement.clientHeight,
      height: view.height,
      offsetTop: view.offsetTop,
      scale: view.scale,
    });
    if (region?.top === last?.top && region?.bottom === last?.bottom) return;
    app.style.top = `${region?.top ?? 0}px`;
    app.style.bottom = `${region?.bottom ?? 0}px`;
    app.toggleAttribute('data-keyboard', !!region);
    keepInView((region?.top ?? 0) - (last?.top ?? 0));
    if (!region) window.scrollTo(0, 0); // le clavier parti, iOS oublie parfois de remettre la page en place
    last = region;
  };
  view.addEventListener('resize', update);
  view.addEventListener('scroll', update);
  return () => {
    view.removeEventListener('resize', update);
    view.removeEventListener('scroll', update);
  };
}

/** L'appli vient de descendre de `shift` : le champ touché ne bouge pas, sauf si une barre le couvre maintenant. */
function keepInView(shift: number) {
  const field = document.activeElement;
  const scroller = field?.closest('[data-scroll]');
  if (!field || !scroller) return;
  scroller.scrollTop += shift;
  const seen = scroller.getBoundingClientRect();
  const { top, bottom } = field.getBoundingClientRect();
  if (bottom > seen.bottom) scroller.scrollTop += bottom - seen.bottom + 8;
  else if (top < seen.top) scroller.scrollTop -= seen.top - top + 8;
}
