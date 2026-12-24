import { useState, type ReactNode } from 'react';
import { showError } from '../errors.ts';
import { ICON_NAMES } from '../kit/Icon.tsx';
import {
  Badge, BigNumber, Button, Calendar, Card, Choice, EmptyState, Icon, IconButton, List, MacroBar, MacroDots, MacroRow,
  NumberField, Page, Ring, SearchField, Section, StateTag, StatusDot, Stepper, TextField, WeekStrip, type DayStatus,
} from '../kit/index.ts';
import { openSheet, push } from '../nav.ts';
import { toast } from '../toast.ts';

const nothing = () => {};
const TODAY = '2026-12-24';
const STATUS: DayStatus[] = ['good', 'over', 'under', 'good', 'empty', 'empty', 'empty'];
const LONG = 'Un texte long : l’entrée de ce midi a rejoint celle d’hier soir, sans rien remplacer.';
const upTo5 = (x: number, direction: number) => (x + direction < 1 || x + direction > 5 ? null : x + direction);

export function Crash(): ReactNode {
  throw new Error('panne inventée');
}

/** Chaque composant dans tous ses états. */
export function DemoKit({ icons }: { icons?: boolean }) {
  const [days, setDays] = useState<readonly string[]>(['2026-12-22', '2026-12-25']);
  const [day, setDay] = useState(TODAY);
  const [text, setText] = useState('');
  const [count, setCount] = useState(3);
  const [weight, setWeight] = useState<number | null>(null);
  const [choice, setChoice] = useState('a');
  const [crashed, setCrashed] = useState(false);
  if (icons) {
    return (
      <Page title="Icônes">
        <Card>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(5rem, 1fr))', gap: 20 }}>
            {ICON_NAMES.map((name) => (
              <div key={name} style={{ display: 'grid', justifyItems: 'center', gap: 6, fontSize: '0.75rem' }}>
                <Icon name={name} size={32} />
                {name}
              </div>
            ))}
          </div>
        </Card>
      </Page>
    );
  }
  const rings: [string, number | null, string, string, string][] = [
    ['Dépassé', 1.2, '', '390', 'de trop'],
    ['Dépassé, inconnues', 2.6, 'au moins', '3 120', 'de trop'],
    ['Inconnues', 0.02, 'au plus', '1 895', 'kcal restantes'],
    ['Sans cible', null, '', '12 633', 'kcal mangées'],
  ];
  return (
    <Page title="Kit" action={<IconButton label="Aide" icon="more" onPress={nothing} />}>
      <Group title="Boutons">
        <Button tone="primary" wide onPress={nothing}>
          Terminé
        </Button>
        <Button tone="primary" wide disabled onPress={nothing}>
          Enregistrer
        </Button>
        <Line>
          <Button onPress={() => toast('3 entrées copiées', async () => {})}>Annonce</Button>
          <Button onPress={() => toast(LONG, async () => {})}>Annonce longue</Button>
          <Button onPress={() => showError(new Error('CHECK constraint failed: kcal >= 0 sk-ant-secret'))}>Erreur</Button>
          <Button
            icon="trash"
            onPress={() =>
              openSheet({
                name: 'confirm',
                title: 'Supprimer « Pain maison » ?',
                text: 'Les repas déjà notés gardent leurs valeurs.',
                action: 'Supprimer',
                run: () => toast('Supprimé'),
              })
            }
          >
            Confirmer
          </Button>
          <Button tone="quiet" onPress={nothing}>
            Discret
          </Button>
          <Button disabled onPress={nothing}>
            Grisé
          </Button>
          <Button onPress={() => push({ name: 'food' })}>Fiche d'aliment</Button>
          <Button onPress={() => push({ name: 'entry', entryId: 0 })}>Écran qui plante</Button>
          <Button onPress={() => setCrashed(true)}>Onglet qui plante</Button>
          {crashed && <Crash />}
        </Line>
        <Line>
          <IconButton label="Appareil photo" icon="camera" tone="fill" onPress={nothing} />
          <IconButton label="Étiquette" icon="label" onPress={nothing} />
          <IconButton label="Grisé" icon="plus" tone="fill" disabled onPress={nothing} />
        </Line>
      </Group>
      <Group title="Champs">
        <SearchField label="Chercher une activité" value={text} onChange={setText} />
        <List>
          <TextField label="Texte" value={text} onChange={setText} placeholder="Facultatif" />
          <NumberField label="Poids" unit="kg" value={weight} onChange={setWeight} min={30} max={300} optional />
          <NumberField label="Nombre entier" value={count} onChange={(x) => setCount(x ?? 0)} min={1} max={50} integer />
        </List>
        <Stepper label="Compteur" value={count} min={1} max={5} onChange={setCount} step={upTo5} />
        <Choice
          label="Pastilles"
          value={choice}
          onChange={setChoice}
          options={[
            { value: 'a', label: 'g' },
            { value: 'b', label: 'œuf sans coquille' },
            { value: 'c', label: 'cuillère à soupe rase' },
            { value: 'd', label: 'une mesure au nom vraiment très long, comme dans la table' },
          ]}
        />
      </Group>
      <Group title="États">
        <Line>
          <StateTag state="cru" />
          <StateTag state="cuit" />
          <Badge>≈</Badge>
          <Badge icon="warning">valeurs douteuses</Badge>
          {(['empty', 'good', 'over', 'under'] as const).map((status) => (
            <StatusDot key={status} status={status} />
          ))}
        </Line>
        <WeekStrip day={day} today={TODAY} onPick={setDay} ringOf={(date) => ({ status: STATUS[(Number(date.slice(8)) + 1) % 7]!, ratio: 0.55 })} />
        <Card>
          <MacroRow>
            <MacroBar macro="protein" ratio={1.4}>
              au moins 118 g
            </MacroBar>
            <MacroBar macro="carbs" ratio={0.25}>
              54 / 212 g
            </MacroBar>
            <MacroBar macro="fat" ratio={null}>
              11 g
            </MacroBar>
          </MacroRow>
        </Card>
        <MacroDots protein={18} carbs={null} fat={11} />
        <EmptyState text="Encore une pesée pour tracer la courbe.">
          <Button onPress={nothing}>Peser</Button>
        </EmptyState>
      </Group>
      <Group title="Anneaux">
        {rings.map(([title, ratio, prefix, number, suffix]) => (
          <div key={title} style={{ paddingBottom: 24 }}>
            <Ring ratio={ratio} foot={ratio !== null && <Button tone="quiet" onPress={nothing}>1 961 − 2 351</Button>}>
              <BigNumber prefix={prefix} number={number} suffix={suffix} onPress={nothing} />
            </Ring>
          </div>
        ))}
      </Group>
      <Group title="Calendrier, plusieurs jours">
        <Calendar
          selected={days}
          today={TODAY}
          onPick={(date) => setDays(days.includes(date) ? days.filter((other) => other !== date) : [...days, date])}
        />
      </Group>
    </Page>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <Section title={title}>
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>{children}</div>
  </Section>
);

const Line = ({ children }: { children: ReactNode }) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>{children}</div>
);
