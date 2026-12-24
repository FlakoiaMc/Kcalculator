import { useState } from 'react';
import { TARGET_LIMITS } from '../../core/targets.ts';
import { useDraft } from '../drafts.ts';
import { Button, Choice, List, MacroDot, MACROS, NumberField, Screen, Section, TextField } from '../kit/index.ts';
import { back, openSheet } from '../nav.ts';

const BASES = ['100 g', '100 ml', '1 pièce'].map((value) => ({ value, label: value }));

/** Le modèle d'une saisie longue : un seul brouillon pour tout l'écran (D4), un bouton qui l'écrit. */
export function DemoFood({ seedName = 'Pain maison' }: { seedName?: string | undefined }) {
  const [draft, setDraft] = useDraft('draft.food', {
    name: seedName,
    basis: '100 g',
    values: { kcal: 250 } as Record<string, number | null>,
  });
  const change = (part: Partial<typeof draft>) => setDraft({ ...draft, ...part });
  const field = (key: string) => ({
    value: draft.values[key] ?? null,
    onChange: (x: number | null) => change({ values: { ...draft.values, [key]: x } }),
  });
  return (
    <Screen
      title="Aliment"
      footer={
        <Button tone="primary" wide disabled={!draft.name.trim()} onPress={back}>
          Créer
        </Button>
      }
    >
      <List>
        <TextField label="Nom" value={draft.name} onChange={(name) => change({ name })} autoFocus />
      </List>
      <Section title="Valeurs pour">
        <Choice label="Valeurs pour" value={draft.basis} onChange={(basis) => change({ basis })} options={BASES} />
      </Section>
      <List>
        <NumberField label="Calories" unit="kcal" min={0} max={902} optional {...field('kcal')} />
        {MACROS.map(({ key, label }) => (
          <NumberField
            key={key}
            label={label}
            leading={<MacroDot macro={key} />}
            unit="g"
            min={0}
            max={100}
            optional
            {...field(key)}
          />
        ))}
      </List>
    </Screen>
  );
}

export function DemoTargets() {
  const [kcal, setKcal] = useState(1961);
  const [grams, setGrams] = useState({ protein: 140, carbs: 212, fat: 61 });
  return (
    <Screen title="Cibles">
      <List>
        <NumberField
          label="Calories"
          unit="kcal"
          integer
          {...TARGET_LIMITS.kcal}
          value={kcal}
          onChange={(x) => x !== null && setKcal(x)}
        />
        {MACROS.map(({ key, label }) => (
          <NumberField
            key={key}
            label={label}
            leading={<MacroDot macro={key} />}
            unit="g"
            integer
            {...TARGET_LIMITS[key]}
            value={grams[key]}
            onChange={(x) => x !== null && setGrams({ ...grams, [key]: x })}
          />
        ))}
      </List>
      <Button tone="primary" wide onPress={back}>
        Enregistrer
      </Button>
      <Button onPress={() => openSheet({ name: 'add' })}>Ouvrir la feuille</Button>
    </Screen>
  );
}
