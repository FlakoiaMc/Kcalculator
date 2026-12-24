import { useDraft } from '../drafts.ts';
import { List, Screen, TextField } from '../kit/index.ts';

/** Ébauche : un aliment créé ou modifié (A12). `seedName` : le nom cherché, à reprendre. */
export function FoodScreen({ seedName = '' }: { foodId?: number; seedName?: string }) {
  const [draft, setDraft] = useDraft('draft.food', { name: seedName });
  return (
    <Screen title="Aliment">
      <List>
        <TextField label="Nom" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} autoFocus />
      </List>
    </Screen>
  );
}
