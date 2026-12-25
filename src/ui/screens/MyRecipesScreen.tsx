import { useState } from 'react';
import { newRecipe } from '../add/add.ts';
import { Button, EmptyState, Screen, Section } from '../kit/index.ts';
import { useLibrary, type ShelfDish } from '../library.ts';
import { openSheet, push } from '../nav.ts';
import { MineCard } from '../recipes/tab/MineCard.tsx';
import styles from '../recipes/tab/Tab.module.css';

const isMine = ({ ref }: ShelfDish) => ref.startsWith('recipe:');

const add = () =>
  openSheet({
    name: 'menu',
    title: 'Ajouter une recette',
    actions: [
      { label: 'Créer à la main', icon: 'edit', run: () => void newRecipe('Nouvelle recette') },
      { label: 'Coller un lien', icon: 'link', run: () => push({ name: 'link' }) },
    ],
  });

/** Les miennes, celles d'un lien ou d'un repas, la dernière notée d'abord ; puis les étoilées de la bibliothèque (R12). */
export function MyRecipesScreen() {
  const { dishes, byRef, stars, state, tables } = useLibrary();
  // L'étoile enlevée ici, la recette reste à sa place, à rétoiler, jusqu'à ce qu'on quitte l'écran.
  const [seen, setSeen] = useState<readonly string[]>([]);
  const fresh = [...stars].filter((ref) => !seen.includes(ref));
  if (fresh.length) setSeen([...fresh, ...seen]);

  const mine = dishes.filter(isMine);
  // Dans `dishes`, une recette que j'ai modifiée a remplacé l'originale : elle n'y est qu'une fois.
  const starred = seen.flatMap((ref) => dishes.find((dish) => dish.ref === ref && !isMine(dish)) ?? []);
  const absent = state === 'waiting' && [...stars].some((ref) => !byRef.has(ref));
  const cards = (some: readonly ShelfDish[]) => (
    <ul className={styles.mine}>
      {some.map((dish) => (
        <MineCard key={dish.ref} dish={dish} starred={stars.has(dish.ref)} />
      ))}
    </ul>
  );
  return (
    <Screen
      title="Mes recettes"
      footer={
        <Button tone="primary" icon="plus" wide onPress={add}>
          Ajouter une recette
        </Button>
      }
    >
      {mine.length > 0 && <Section title="Les miennes">{cards(mine)}</Section>}
      {starred.length > 0 && <Section title="Étoilées">{cards(starred)}</Section>}
      {absent && <p className={styles.quiet}>Tes étoilées de la bibliothèque reviendront avec du réseau.</p>}
      {!mine.length && !starred.length && !absent && (tables || state === 'waiting') && (
        <EmptyState text="Rien encore. Crée une recette, colle un lien, ou touche l'étoile d'une recette qui te plaît." />
      )}
    </Screen>
  );
}
