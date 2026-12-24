import { useState } from 'react';
import { fmtKcal } from '../../core/format.ts';
import { MEAL_LABELS } from '../../core/meal.ts';
import { baseUnit, counterOf, PORTIONS } from '../../core/measure.ts';
import { MEALS, type Meal } from '../../core/types.ts';
import {
  ActionRow, Button, Choice, DayField, IconButton, List, MacroDots, Row, Screen, Section, SelectField, StateTag, Stepper,
  StepperField, TimeField, TitleField,
} from '../kit/index.ts';
import { back, openSheet } from '../nav.ts';
import { toast } from '../toast.ts';
import { removeLine, saveDemo, useDemo } from './demo.ts';

const again = { label: 'Noter à nouveau', icon: 'again', run: () => toast('Noté à nouveau') } as const;
const meals = MEALS.map((value) => ({ value, label: MEAL_LABELS[value] }));
const units = ['g', 'œuf sans coquille', 'cuillère à soupe rase'].map((value) => ({ value, label: value }));

/** Le modèle d'un écran poussé : nom modifiable, formulaire, lignes à balayer, éditeur ouvert dans une ligne. */
export function DemoEntry() {
  const { lines, name, portions, grams } = useDemo();
  const [day, setDay] = useState('2026-12-24');
  const [time, setTime] = useState('12:30');
  const [meal, setMeal] = useState<Meal>('lunch');
  const [unit, setUnit] = useState('g');
  const [open, setOpen] = useState<number>();
  return (
    <Screen
      title="Entrée"
      heading={
        <TitleField
          label="Nom"
          value={name}
          onChange={(name) => saveDemo({ name })}
          placeholder="Oeuf cru, riz blanc, tomate sans précision"
        />
      }
      action={
        <IconButton
          label="Plus : Entrée"
          icon="more"
          onPress={() => openSheet({ name: 'menu', title: 'Entrée', actions: [again] })}
        />
      }
    >
      <List>
        <DayField label="Jour" value={day} onChange={setDay} />
        <TimeField label="Heure" value={time} onChange={setTime} />
        <SelectField label="Repas" value={meal} onChange={setMeal} options={meals} />
      </List>
      <List>
        <StepperField
          label="Portions"
          value={portions}
          {...PORTIONS}
          onChange={(portions) => saveDemo({ portions })}
        />
      </List>
      <Section title="Pour 1 portion" aside="au moins 396 kcal">
        <List>
          {lines.map((line) => (
            <Row
              key={line.id}
              title={line.name}
              tags={<StateTag state={line.state} />}
              detail={line.quantity}
              value={fmtKcal(line.kcal)}
              onPress={() => setOpen(open === line.id ? undefined : line.id)}
              menu={[{ label: "Changer l'aliment", icon: 'edit', run: () => toast('Changer') }]}
              onDelete={() => void removeLine(line)}
            >
              {open === line.id && (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14 }}>
                  <MacroDots {...line} />
                  <Stepper
                    label="Quantité"
                    value={grams}
                    {...counterOf(baseUnit('g'))}
                    onChange={(grams) => saveDemo({ grams })}
                  />
                  <Choice label="Mesure" value={unit} onChange={setUnit} options={units} />
                </div>
              )}
            </Row>
          ))}
          <ActionRow label="Ajouter un aliment" icon="plus" onPress={() => openSheet({ name: 'add', entryId: 1 })} />
        </List>
      </Section>
      <Button wide icon="again" onPress={() => toast('Noté à nouveau', async () => {})}>
        Noter à nouveau
      </Button>
      <Button tone="quiet" wide icon="trash" onPress={() => (back(), toast('Entrée supprimée', async () => {}))}>
        Supprimer
      </Button>
    </Screen>
  );
}
