import { useRef } from 'react';
import { useHasKey } from '../../ai/key.ts';
import type { LinkRecipe } from '../../db/links.ts';
import { useDraft } from '../drafts.ts';
import { Button, EmptyState, Screen } from '../kit/index.ts';
import { Address, createByHand } from '../link/Address.tsx';
import { Form } from '../link/Form.tsx';
import { goTab } from '../nav.ts';

interface LinkDraft {
  /** Tel que tapé. */
  address: string;
  /** Une fois lue : elle ne se relit pas, l'appel est payé (D4). */
  recipe: LinkRecipe | null;
}

/** Une recette de n'importe quel site, lue par Claude, à relire avant de la ranger (R13, I22). */
export function LinkScreen() {
  const [draft, setDraft] = useDraft<LinkDraft>('draft.link', { address: '', recipe: null });
  const keyed = useHasKey();
  const latest = useRef(draft);
  const set = (next: LinkDraft) => {
    latest.current = next;
    setDraft(next);
  };

  if (draft.recipe) return <Form recipe={draft.recipe} change={(next) => set({ ...latest.current, recipe: next(latest.current.recipe!) })} />;
  if (!keyed)
    return (
      <Screen title="Coller un lien">
        <EmptyState text="Ajoute ta clé pour lire une page.">
          <Button tone="primary" wide icon="key" onPress={() => goTab('settings')}>
            Ouvrir Réglages
          </Button>
          <Button wide icon="edit" onPress={createByHand}>
            Créer à la main
          </Button>
        </EmptyState>
      </Screen>
    );
  return (
    <Address
      typed={draft.address}
      onType={(address) => set({ ...latest.current, address })}
      onRead={(recipe) => set({ ...latest.current, recipe })}
    />
  );
}
