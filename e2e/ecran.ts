/** Le contrôle d'un écran, le même partout : ce qui se touche mal, se lit mal, se fait couper ou ne se dit pas. */
import { expect, type Page } from '@playwright/test';

/** Largeur d'écran, taille de texte en %. Un iPhone SE en grand texte est le cas le plus serré. */
const SIZES = [[390, 100], [320, 100], [390, 200], [320, 200]] as const;
/** Ce qu'il faut regarder à l'œil : l'écran courant, un iPhone SE, et le cas le plus serré. */
const SHOTS = ['390-100', '320-100', '320-200'];

/**
 * L'écran tel qu'il est maintenant, dans chaque taille. Dépose trois captures dans .captures/ : <nom>-390-100.png, <nom>-320-100.png et <nom>-320-200.png.
 * `npm run planche -- <nom>` les assemble. L'iPhone est en sombre pendant ce temps : l'appli, elle, reste claire (E1).
 */
export async function checkScreen(page: Page, nom: string): Promise<void> {
  const size = page.viewportSize()!;
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await page.evaluate(() => document.fonts.ready);
  for (const [width, text] of SIZES) {
    await page.setViewportSize({ width, height: 844 });
    await setText(page, text);
    expect.soft(await page.evaluate(audit), `${nom}, ${width} px, texte à ${text} %`).toEqual([]);
    const shot = `${width}-${text}`;
    if (SHOTS.includes(shot)) await page.screenshot({ path: `.captures/${nom}-${shot}.png`, animations: 'disabled' });
  }
  await setText(page, 100);
  await page.setViewportSize(size);
  await page.emulateMedia({ colorScheme: null, reducedMotion: null });
}

/** Comme le réglage de taille de texte d'iOS, que suit `font: -apple-system-body`. */
async function setText(page: Page, percent: number): Promise<void> {
  await page.evaluate(async (percent) => {
    document.documentElement.style.fontSize = percent === 100 ? '' : `${(17 * percent) / 100}px`;
    // La mise en page suit, et les animations en cours se terminent : le contrôle lit un écran posé.
    await new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)));
    const running = Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
    await Promise.race([running, new Promise((next) => setTimeout(next, 600))]);
  }, percent);
}

/** S'exécute dans la page, donc sans rien d'extérieur. Rend la liste des défauts, vide si tout va bien. */
export function audit(): string[] {
  const problems: string[] = [];
  const active = [...document.querySelectorAll('#root *')].filter((el) => !el.closest('[inert]') && el.getClientRects().length);

  for (const el of active.filter((el) => el.matches('button, input, select, textarea'))) {
    const { width, height } = el.getBoundingClientRect();
    if (Math.min(width, height) < 43.5) problems.push(`cible de ${width.toFixed()} × ${height.toFixed()} : ${label(el)}`);
    const said = el.getAttribute('aria-label') ?? el.getAttribute('aria-labelledby') ?? el.textContent!.trim();
    if (!said && !(el as HTMLInputElement).labels?.length) problems.push(`sans nom pour VoiceOver : ${label(el)}`);
  }
  if (document.documentElement.scrollWidth > innerWidth) problems.push(`l'écran déborde en largeur : ${document.documentElement.scrollWidth} px`);

  type Colour = [number, number, number, number];
  const parse = (css: string) => {
    const [r = 0, g = 0, b = 0, a = 1] = css.match(/[\d.]+/g)!.map(Number);
    // Un color-mix() se lit « color(srgb 0.2 0.1 0.2 / 0.5) » : de 0 à 1, et non de 0 à 255.
    return (css.startsWith('color(') ? [r * 255, g * 255, b * 255, a] : [r, g, b, a]) as Colour;
  };
  const over = ([r, g, b, a]: Colour, [R, G, B]: Colour): Colour => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
  const behind = (el: Element | null): Colour => {
    if (!el) return [255, 255, 255, 1];
    const colour = parse(getComputedStyle(el).backgroundColor);
    const under = colour[3] === 1 ? colour : over(colour, behind(el.parentElement));
    // Le rond d'un bouton à icône est peint par son ::before (kit/Button.module.css).
    const round = getComputedStyle(el, '::before');
    return el.matches('button') && round.content !== 'none' ? over(parse(round.backgroundColor), under) : under;
  };
  const light = (colour: Colour) => {
    const [r, g, b] = colour.map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)) as Colour;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (el: Element, colour: string) => {
    const back = behind(el);
    const [a, b] = [light(over(parse(colour), back)), light(back)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  const read = (el: Element, colour: string, least: number, what = '') => {
    const ratio = contrast(el, colour);
    if (ratio < least) problems.push(`contraste de ${ratio.toFixed(2)} : ${label(el)}${what}`);
  };

  for (const el of active) {
    const style = getComputedStyle(el);
    // `data-decor` : un pictogramme dont le sens est écrit juste à côté.
    if (el.matches('svg') && !el.closest(':disabled, [data-decor]')) read(el, style.color, 3, ' (icône)');
    if (el.matches('input, textarea') && !el.matches('[type=radio]')) {
      read(el, style.color, 4.5);
      read(el, getComputedStyle(el, '::placeholder').color, 4.5, ' (invite)');
      if (el.scrollWidth > el.clientWidth + 1) problems.push(`champ trop étroit : ${label(el)}`);
    }
    if (el instanceof HTMLSelectElement) {
      // Une copie du texte, dans la même police : un canevas ignore les chiffres alignés et l'espacement des lettres.
      const copy = document.body.appendChild(document.createElement('span'));
      copy.textContent = el.selectedOptions[0]?.text ?? '';
      const { fontFamily, fontSize, fontWeight, fontVariantNumeric, letterSpacing } = style;
      Object.assign(copy.style, { position: 'absolute', whiteSpace: 'nowrap', fontFamily, fontSize, fontWeight, fontVariantNumeric, letterSpacing });
      const wide = copy.getBoundingClientRect().width;
      copy.remove();
      const room = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      if (wide > room + 1) problems.push(`choix coupé : ${el.selectedOptions[0]!.text} (${label(el)})`);
    }
    // Les hampes d'une police dépassent un peu de la ligne, sans rien y perdre : celles de Manrope, d'un cinquième.
    const slack = 1 + parseFloat(style.fontSize) * 0.2;
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent!.trim() || style.visibility === 'hidden') continue;
      read(el, style.color, 4.5);
      if (style.clipPath !== 'none') continue; // dit par VoiceOver, pas dessiné
      if (style.webkitLineClamp !== 'none' && el.closest('[aria-label]')) continue; // coupé exprès : le nom entier se dit
      if (el.closest('[aria-hidden]')) continue; // le petit titre d'une barre peut être coupé : l'écran a son grand titre
      // « grand-mère » peut passer à la ligne après son trait d'union.
      for (const word of node.textContent!.matchAll(/[^\s-]+-?|-/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const rects = [...range.getClientRects()].filter(({ width }) => width > 0.5);
        if (word[0].length < 14 && !/^\d{8,}$/.test(word[0]) && new Set(rects.map(({ top }) => Math.round(top))).size > 1) problems.push(`mot coupé en deux : ${word[0]}`);
        for (let box = el as Element | null; box && box.id !== 'root'; box = box.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(box);
          // Un carrousel : chaque page se juge dans sa propre largeur, même hors de l'écran.
          const page = overflowX === 'auto' && box.scrollWidth > box.clientWidth + 1 && [...box.children].find((child) => child.contains(el));
          const edge = (page || box).getBoundingClientRect();
          const clipsX = overflowX !== 'visible' || box.matches('button, label');
          const clipsY = overflowY === 'hidden' || box.matches('button');
          const out = rects.some(
            (rect) =>
              (clipsX && (rect.left < edge.left - 1 || rect.right > edge.right + 1)) ||
              (clipsY && (rect.top < edge.top - slack || rect.bottom > edge.bottom + slack)),
          );
          if (out) problems.push(`hors de son cadre : ${word[0]} (${label(el)})`);
          if (out || page || overflowY === 'auto') break;
        }
      }
    }
  }
  return [...new Set(problems)];

  function label(el: Element) {
    const name = el.getAttribute('aria-label') ?? (el.textContent!.trim() || el.id || el.tagName);
    return `${name.slice(0, 40)} <${el.tagName.toLowerCase()}>`;
  }
}
