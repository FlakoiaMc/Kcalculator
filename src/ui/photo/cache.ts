/** Une photo ouverte, et combien d'images l'affichent. `url` : null si elle manque ou ne se lit pas ; `ready` : la même, une fois ouverte. */
interface Held {
  url: Promise<string | null>;
  ready?: string;
  users: number;
}

/**
 * Les dernières photos montrées restent ouvertes : le journal se relit sans les recharger. Au-delà de `limit`, les plus
 * anciennes se ferment, sauf celles à l'écran (D12).
 */
export function photoCache(open: (name: string) => Promise<string | null>, close: (url: string) => void, limit = 30) {
  const held = new Map<string, Held>();

  const trim = () => {
    for (const [name, { url, users }] of held) {
      if (held.size <= limit) return;
      if (users) continue;
      held.delete(name);
      void url.then((ready) => ready && close(ready));
    }
  };

  /** Rend l'adresse, et de quoi la rendre quand l'image ne s'affiche plus. */
  const take = (name: string): { url: Promise<string | null>; release: () => void } => {
    const photo: Held = held.get(name) ?? { url: open(name).catch(() => null), users: 0 };
    photo.users++;
    held.delete(name);
    held.set(name, photo); // la dernière montrée passe en fin de file
    void photo.url.then((ready) => {
      if (ready) photo.ready = ready;
      else if (held.get(name) === photo) held.delete(name); // une analyse vient peut-être de la ranger
    });
    return {
      url: photo.url,
      release: () => {
        photo.users--;
        setTimeout(trim); // l'écran qui remplace celui-ci a pu la reprendre
      },
    };
  };
  /** `ready` : déjà ouverte, son adresse sans attendre ; un écran qui revient la montre du premier coup. */
  return Object.assign(take, { ready: (name: string): string | undefined => held.get(name)?.ready });
}
