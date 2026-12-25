import { useMemo, useState } from 'react';
import { lineOf } from '../../ai/link.ts';
import { entryName } from '../../core/entryName.ts';
import { toQuantity } from '../../core/match.ts';
import { fmtQuantity, PORTIONS } from '../../core/measure.ts';
import { lineAmounts, totals } from '../../core/nutrition.ts';
import { weightToConfirm } from '../../core/review.ts';
import { fold } from '../../core/search.ts';
import { NUTRIENTS, type Basis, type Values } from '../../core/types.ts';
import { linkFoods, saveLink, servedLine, type LinkFood, type LinkLine, type LinkRecipe } from '../../db/links.ts';
import addStyles from '../add/Add.module.css';
import entryStyles from '../entry/Entry.module.css';
import { QuantityRow, type LineBadge } from '../entry/QuantityRow.tsx';
import { foodsNow } from '../foods.ts';
import { Button, List, NumberField, Screen, Section, StepperField, TitleField } from '../kit/index.ts';
import { useLayer } from '../layer.ts';
import { libraryNow, readLibrary, useLibrary } from '../library.ts';
import { useLive, write } from '../live.ts';
import { back, push, useNav } from '../nav.ts';
import { picturedOf } from '../recipe/pictured.ts';
import { PortionValues } from '../recipe/PortionValues.tsx';
import { MINUTES } from '../recipe/recipe.ts';
import { RecipePicture } from '../recipe/RecipePicture.tsx';
import { toast } from '../toast.ts';
import { Finder } from './Finder.tsx';
import styles from './Link.module.css';

interface FormProps {
  recipe: LinkRecipe;
  /** Part de la recette telle qu'elle est au moment du changement : une photo ou « Annuler » arrivent après coup. */
  change: (next: (now: LinkRecipe) => LinkRecipe) => void;
}

/** La recette lue, pour accord : rien n'est encore écrit (R13). */
export function Form({ recipe, change }: FormProps) {
  const { id: layer } = useLayer();
  const { tables } = useLibrary();
  const [open, setOpen] = useState<number>();
  const [finding, setFinding] = useState<number>();
  const [saving, setSaving] = useState(false);
  const { address, title, portions, estimated, minutes, photo, lines } = recipe;
  const ids = lines.map(({ foodId }) => foodId);
  const foods = useLive((db) => linkFoods(db, ids, tables), [ids.join(), tables]);
  const served = useMemo(() => foods && lines.map((line) => servedLine(line, foods)), [foods, lines]);
  if (!foods || !served) return <Screen title="Coller un lien">{null}</Screen>;

  const patch = (part: Partial<LinkRecipe>) => change((now) => ({ ...now, ...part }));
  const setLine = (id: number, next: (line: LinkLine) => Partial<LinkLine>) =>
    change((now) => ({ ...now, lines: now.lines.map((line) => (line.id === id ? { ...line, ...next(line) } : line)) }));
  const remove = (line: LinkLine, name: string) => {
    change((now) => ({ ...now, lines: now.lines.filter(({ id }) => id !== line.id) }));
    toast(`${entryName('', [name])} supprimé`, async () =>
      change((now) => ({ ...now, lines: [...now.lines.filter(({ id }) => id !== line.id), line].toSorted((a, b) => a.id - b.id) })),
    );
  };
  const choose = (line: LinkLine, foodId: number) => {
    const basis = foodsNow()?.find(({ item }) => item.id === foodId)?.item.basis ?? 'g';
    // Le poids reste (J13) ; compté à la pièce, il n'en disait rien : celui de la page revient.
    setLine(line.id, (now) => {
      const counted = now.foodId !== null && foods.get(now.foodId)?.food.basis === 'piece';
      return { foodId, ...toQuantity(lineOf(now.name, counted ? now.grams : now.quantity * now.unit_amount), basis, []).quantity };
    });
    setFinding(undefined);
  };
  const save = async () => {
    setSaving(true);
    try {
      await readLibrary();
      const id = await write((db) => saveLink(db, recipe, libraryNow().tables));
      if (useNav.getState().layers.at(-1)?.id !== layer) return; // quitté entre-temps
      back(); // d'abord : le brouillon part avec l'écran
      push({ name: 'dish', ref: `recipe:${id}` });
      toast('Rangée dans « Mes recettes ».');
    } catch {
      setSaving(false); // write() a déjà montré l'erreur ; la saisie reste
    }
  };

  const problem = !title.trim() ? 'Il manque le nom.' : !lines.length ? 'Il manque un ingrédient.' : '';
  const byKcal = served.map((line, i) => ({ line, i, kcal: lineAmounts(line).kcal ?? 0 })).toSorted((a, b) => b.kcal - a.kcal);
  return (
    <Screen
      title="Coller un lien"
      heading={
        <div className={entryStyles.top}>
          <RecipePicture
            photo={photo}
            foods={byKcal.map(({ i }) => pictured(lines[i]!, cardOf(lines[i]!, foods), tables))}
            pastel="peach"
            onPhoto={(next) => {
              patch({ photo: next });
              if (!next) toast('Photo retirée', async () => patch({ photo }));
            }}
          />
          <div className={entryStyles.title}>
            <TitleField label="Nom" value={title} onChange={(title) => patch({ title })} placeholder="Nom de la recette" />
            <a className={styles.from} href={address} target="_blank" rel="noreferrer">
              Lue sur {new URL(address).hostname.replace(/^www\./, '')}
            </a>
          </div>
        </div>
      }
      footer={
        <>
          <p className={addStyles.problem} role="status">
            {problem}
          </p>
          <Button tone="primary" wide disabled={saving || !!problem} onPress={() => void save()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <List>
        <StepperField
          label={estimated ? 'Portions estimées' : 'Portions'}
          value={portions}
          {...PORTIONS}
          onChange={(portions) => patch({ portions, estimated: false })}
        />
        <NumberField label="Temps" unit="min" {...MINUTES} value={minutes} onChange={(minutes) => patch({ minutes })} />
      </List>
      {lines.length > 0 && (
        <Section title="Pour 1 portion">
          <PortionValues portion={totals(served, 1 / portions)} lines={lines.length} />
        </Section>
      )}
      {lines.length > 0 && (
        <Section title="Ingrédients" aside="poids crus, tout le plat">
          <div className={entryStyles.foods}>
            <List>
              {lines.flatMap((line, i) => {
                const card = cardOf(line, foods);
                const name = card?.food.name ?? line.name;
                const values = card?.food ?? UNKNOWN;
                const shown = { ...pickValues(values), ...line, basis: card?.food.basis ?? ('g' as const) };
                return [
                  <QuantityRow
                    key={line.id}
                    line={{ ...shown, food_id: card ? line.foodId : null, barcode: null, from_food_id: null, name, amounts: lineAmounts(shown) }}
                    card={card ?? null}
                    open={open === line.id}
                    badges={badgesOf(line, shown.basis, card && name)}
                    find={
                      <div className={entryStyles.ways} role="group" aria-label={`Compléter ${name}`}>
                        <Button icon="search" onPress={() => setFinding(line.id)}>
                          Chercher
                        </Button>
                      </div>
                    }
                    menu={[{ label: "Changer l'aliment", icon: 'edit', run: () => setFinding(line.id) }]}
                    onToggle={() => setOpen(open === line.id ? undefined : line.id)}
                    onQuantity={async (next) => setLine(line.id, (now) => ({ ...next(now), origin: 'user' }))}
                    onCorrect={() => card && push({ name: 'food', foodId: card.food.id })}
                    onDelete={() => remove(line, name)}
                  />,
                  ...(finding === line.id
                    ? [<Finder key={`${line.id} chercher`} name={line.name} onPick={(id) => choose(lines[i]!, id)} onClose={() => setFinding(undefined)} />]
                    : []),
                ];
              })}
            </List>
          </div>
        </Section>
      )}
    </Screen>
  );
}

const UNKNOWN = Object.fromEntries(NUTRIENTS.map((key) => [key, null])) as Values;
const pickValues = (values: Values) => Object.fromEntries(NUTRIENTS.map((key) => [key, values[key]])) as Values;

const cardOf = ({ foodId }: LinkLine, foods: ReadonlyMap<number, LinkFood>) => (foodId === null ? undefined : foods.get(foodId));

const pictured = (line: LinkLine, card: LinkFood | undefined, tables: Parameters<typeof picturedOf>[0]) => picturedOf(tables, card?.food.name ?? line.name, card?.food);

/** « 300 g » écrit par la page et « 300 g » compté disent la même chose. */
const bare = (text: string) => text.replace(/\s/g, '');

/** Ce que la page écrit : « 2 gousses », et de quoi, si l'aliment retenu ne le dit pas. Un poids étonnant se confirme (I8). */
function badgesOf(line: LinkLine, basis: Basis, food: string | undefined): LineBadge[] {
  const words = fold(line.name).match(/[a-z\d]+/g) ?? [];
  const named = food === undefined || words.every((word) => fold(food).includes(word.replace(/[sx]$/, '')));
  const same = bare(line.said) === bare(fmtQuantity(line, basis));
  const said = [named ? '' : line.name, same ? '' : line.said].filter(Boolean).join(', ');
  return [...(said ? [[said] as LineBadge] : []), ...(weightToConfirm({ ...line, basis }) ? [['poids à confirmer', 'warning'] as LineBadge] : [])];
}
