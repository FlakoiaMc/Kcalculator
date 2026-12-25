/** Ce qui dépasse, partout, dans un dessin : l'encre hachurée de crème (E4). S'emploie par `url(#id)`. */
export function Hatch({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="7" height="7" fill="var(--text)" />
        <rect width="2.6" height="7" fill="var(--empty)" />
      </pattern>
    </defs>
  );
}
