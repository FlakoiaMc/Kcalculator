import { useState } from 'react';
import { dayTitle } from '../../core/day.ts';
import { fmt, fmtGrams, fmtKcal, headline } from '../../core/format.ts';
import {
  Badge, BigNumber, Button, EmptyState, FloatingButton, List, MacroBar, MacroDots, MacroRow, Page, Ring, Row, Section,
  WeekStrip,
} from '../kit/index.ts';
import { openSheet, push, setDay, useNav, type MenuAction } from '../nav.ts';
import { toast } from '../toast.ts';

const TARGET = { protein: 140, carbs: 212, fat: 61 };
const EATEN = { protein: 18, carbs: 54, fat: 11 };

/** Le modèle de l'accueil : la place de chaque morceau du kit. */
export function DemoHome() {
  const { day, today } = useNav();
  const [mode, setMode] = useState<'remaining' | 'eaten'>('remaining');
  const [budget, eaten] = [1961, day > today ? 0 : day < today ? 2081 : 633];
  const menu = (title: string): MenuAction[] => [
    { label: 'Noter à nouveau', icon: 'again', run: () => toast(`${title} : noté à nouveau`, async () => {}) },
    { label: 'Supprimer', icon: 'trash', run: () => toast('Entrée supprimée', async () => {}) },
  ];
  const entry = (title: string, time: string, kcal: number | null, macros: Parameters<typeof MacroDots>[0], review = false) => (
    <Row
      title={title}
      tags={review && <Badge>≈</Badge>}
      detail={
        <>
          {time} <MacroDots {...macros} />
        </>
      }
      value={fmtKcal(kcal)}
      onPress={() => push({ name: 'entry', entryId: 1 })}
      menu={menu(title)}
    />
  );
  return (
    <Page
      title={dayTitle(day, today)}
      onTitle={() => openSheet({ name: 'calendar', day, pick: setDay })}
      floating={<FloatingButton label="Ajouter" onPress={() => openSheet({ name: 'add' })} />}
    >
      <WeekStrip day={day} today={today} onPick={setDay} />
      <Ring
        ratio={eaten / budget}
        foot={
          <Button tone="quiet" onPress={() => push({ name: 'targets' })}>
            {fmt(budget)} − {fmt(eaten)}
          </Button>
        }
      >
        <BigNumber
          {...headline({ budget, eaten, unknown: 0, mode })}
          onPress={() => setMode(mode === 'eaten' ? 'remaining' : 'eaten')}
        />
      </Ring>
      <MacroRow>
        {(['protein', 'carbs', 'fat'] as const).map((macro) => (
          <MacroBar key={macro} macro={macro} ratio={eaten ? EATEN[macro] / TARGET[macro] : 0}>
            {mode === 'eaten' ? `${fmt(EATEN[macro])} / ${fmtGrams(TARGET[macro])}` : fmtGrams(TARGET[macro] - EATEN[macro])}
          </MacroBar>
        ))}
      </MacroRow>
      {eaten === 0 ? (
        <EmptyState text="Rien noté.">
          <Button icon="copy" onPress={() => toast('3 entrées copiées', async () => {})}>
            Copier d'hier
          </Button>
        </EmptyState>
      ) : (
        <>
          <Section title="Petit-déjeuner" aside={fmtKcal(237)}>
            <List>{entry('Yaourt nature, flocon d’avoine, banane', '08:10', 237, { protein: 9, carbs: 41, fat: 4 })}</List>
          </Section>
          <Section title="Déjeuner" aside="au moins 396 kcal">
            <List>
              {entry('Oeuf cru, riz blanc, tomate sans précision', '12:30', 396, { protein: 18, carbs: 54, fat: 11 }, true)}
              {entry('Barre aux céréales du placard', '13:05', null, { protein: null, carbs: null, fat: null })}
            </List>
          </Section>
        </>
      )}
    </Page>
  );
}
