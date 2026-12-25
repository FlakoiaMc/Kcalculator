import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { stocked, stockedFood, tablesReady, useScan, type Stocked } from '../../ai/fridge.ts';
import { useHasKey } from '../../ai/key.ts';
import { daysBetween } from '../../core/day.ts';
import { fmtKcal } from '../../core/format.ts';
import { changeFood, putInStock, stillGood, stockItems, type StockView } from '../../db/stock.ts';
import { useOnline } from '../entry/online.ts';
import { askedNow, forgetAsk, openFood, remove, takePhoto, type Ask, type Shown } from '../fridge/actions.ts';
import { Cupboards } from '../fridge/Cupboards.tsx';
import { FoodSearch } from '../fridge/FoodSearch.tsx';
import styles from '../fridge/Fridge.module.css';
import { spokenFood } from '../fridge/Photos.tsx';
import { pictured } from '../fridge/picture.ts';
import { useCamera } from '../fridge/useCamera.tsx';
import { Button, Card, EmptyState, Icon, IconButton, pastelStyle, Screen, type Pastel } from '../kit/index.ts';
import { useLibrary } from '../library.ts';
import { currentDb, useLive, write } from '../live.ts';
import { back, push, useNav } from '../nav.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { toast } from '../toast.ts';

const TONES: readonly Pastel[] = ['sage', 'lavender', 'rose', 'peach', 'butter', 'sky'];

/** Passé ce nombre de jours, la liste se met en doute (F4). */
const FRESH = 5;
const seenText = (days: number): string => (days <= 0 ? "Vu aujourd'hui" : days === 1 ? 'Vu hier' : `Vu il y a ${days} jours`);

/** Une fiche choisie, ou un nom que la base n'a pas : ce qu'on en range (R23). */
async function named(picked: number | string): Promise<Stocked> {
  const tables = await tablesReady();
  return typeof picked === 'number' ? stockedFood(currentDb(), tables, picked) : stocked(currentDb(), tables, picked, null);
}

/** Ce qu'il y a dans le frigo et les placards (F4, F5). */
export function StockScreen() {
  const items = useLive(async (db) => ({ fridge: await stockItems(db, 'fridge'), cupboard: await stockItems(db, 'cupboard') }), []);
  const { tables, cards } = useLibrary();
  const { scan } = useScan();
  const today = useNav((state) => state.today);
  const claude = [useHasKey(), useOnline()].every(Boolean);
  const [search, setSearch] = useState<Ask | undefined>(askedNow);
  /** Venu d'un cadre de la photo, on y retourne une fois l'aliment corrigé. */
  const [fromPhoto] = useState(() => !!askedNow()?.fix);

  const [input, open] = useCamera((photo) => {
    void takePhoto(photo, 'new');
    const below = useNav.getState().layers.at(-2);
    if (below?.kind === 'screen' && below.screen.name === 'fridge') back();
    else push({ name: 'fridge' });
  });

  useEffect(forgetAsk, []);

  if (!items) return <Screen title="Dans mon frigo">{null}</Screen>;

  const rank = new Map((scan?.seen ?? []).map(({ key }, i) => [key, i]).reverse() as [string, number][]);
  const at = ({ key }: StockView) => rank.get(key) ?? Infinity;
  const fridge = items.fridge.toSorted((a, b) => at(a) - at(b) || a.name.localeCompare(b.name, 'fr'));
  const oldest = fridge.flatMap(({ seen_on }) => seen_on ?? []).sort()[0];
  const days = oldest ? daysBetween(oldest, today) : 0;

  // Dans le geste, pour le clavier.
  const ask = (next: Ask) => flushSync(() => setSearch(next));
  const add = async (place: Ask['place'], picked: number | string) => {
    const food = await named(picked);
    if (items[place].some(({ key }) => key === food.key)) return toast(`Déjà là : ${food.name}`);
    await write((tx) => putInStock(tx, [{ place, ...food, seen_on: place === 'fridge' ? today : null }]));
    toast(`Ajouté : ${food.name}`);
  };
  const fix = async (place: Ask['place'], { key, rank }: Shown, picked: number | string) => {
    const food = await named(picked);
    await write((tx) => changeFood(tx, { place, key, ...(rank !== undefined && { rank }) }, food));
    setSearch(undefined);
    if (fromPhoto) back();
  };
  const finder = search && (
    <FoodSearch
      key={`${search.place} ${search.fix?.key}`}
      title={search.fix ? `Corriger : ${search.fix.name}` : search.place === 'cupboard' ? 'Ajouter à mes placards' : 'Ajouter un aliment'}
      fixing={!!search.fix}
      {...(search.fix?.others && { others: search.fix.others })}
      onPick={(picked) => void (search.fix ? fix(search.place, search.fix, picked) : add(search.place, picked))}
      onClose={() => setSearch(undefined)}
    />
  );
  /** Ce que Claude pensait d'autre, sur n'importe laquelle de ses photos (I10). */
  const othersOf = (key: string) => [...new Set((scan?.seen ?? []).filter((one) => one.key === key).flatMap(({ others }) => others))];
  const touch = (food: StockView) => openFood(food, () => ask({ place: 'fridge', fix: { ...food, others: othersOf(food.key) } }));

  return (
    <Screen
      title="Dans mon frigo"
      action={claude && <IconButton label="Reprendre une photo" icon="camera" tone="top" onPress={open} />}
      // Clavier ouvert, il prendrait la place des réponses.
      footer={
        !search && (
          <Button tone="primary" wide onPress={() => push({ name: 'feasible' })}>
            Voir les recettes possibles
          </Button>
        )
      }
    >
      {input}
      {days > FRESH && (
        <Card>
          <div className={styles.old} role="status">
            <p>{seenText(days)}. Toujours bon ?</p>
            <Button onPress={() => void write((db) => stillGood(db, today))}>Oui</Button>
          </div>
        </Card>
      )}
      {fridge.length > 0 ? (
        <ul className={styles.grid} aria-label="Dans mon frigo">
          {fridge.map((food, i) => (
            <li key={food.key} className={styles.tile} style={pastelStyle(TONES[i % TONES.length]!)}>
              <button type="button" className={styles.food} aria-label={spokenFood(food)} onClick={() => touch(food)}>
                <FoodPicture food={pictured(tables, food)} size={52} />
                <b>{food.name}</b>
                {fmtKcal(food.kcal)}
              </button>
              <IconButton label={`Retirer ${food.name}`} icon="close" onPress={() => void remove({ place: 'fridge', key: food.key }, food.name)} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState text={claude ? 'Rien dans la liste. Prends ton frigo en photo, ou ajoute ce que tu as.' : 'Sans Claude, compose ta liste.'} />
      )}
      {search?.place === 'fridge' ? (
        finder
      ) : (
        <div className={styles.about}>
          <p>
            {fridge.length > 0 && 'Calories pour 100\u00a0g'}
            {fridge.length > 0 && days <= FRESH && <span>{seenText(days)}</span>}
          </p>
          <button type="button" className={styles.add} onClick={() => ask({ place: 'fridge' })}>
            <Icon name="plus" size={18} />
            Ajouter un aliment
          </button>
        </div>
      )}
      {search?.place === 'cupboard' && finder}
      <Cupboards items={items.cupboard} cards={cards} onAdd={() => ask({ place: 'cupboard' })} />
    </Screen>
  );
}
