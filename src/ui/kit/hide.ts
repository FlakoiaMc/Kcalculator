/** Ce qui est couvert, ou hors de l'écran, ne répond plus : ni au doigt, ni au clavier, ni à VoiceOver. */
export const hide = (hidden: boolean) => (hidden ? ({ inert: true, 'aria-hidden': true } as const) : {});
