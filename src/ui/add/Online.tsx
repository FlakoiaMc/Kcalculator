import { useEffect, useRef, useState } from 'react';
import { OffError, searchOnline, type OnlineHit } from '../../off/client.ts';
import { showError } from '../errors.ts';
import { ActionRow, Button, Card, IconButton, List, Row, Section } from '../kit/index.ts';
import { addOnline, offText } from './add.ts';
import styles from './Add.module.css';

type Search = 'idle' | 'busy' | { hits: OnlineHit[] } | { failure: string };
type Reading = { code: string; open: boolean; failure?: string };

/**
 * « Produits en ligne » (P9) : un appel par appui, jamais à la frappe. À monter avec `key={query}` : un autre texte
 * repart de zéro. `replacing` : on choisit l'aliment d'une ligne, sans +.
 */
export function Online({ query, replacing }: { query: string; replacing: boolean }) {
  const [search, setSearch] = useState<Search>('idle');
  const [reading, setReading] = useState<Reading>();
  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
    return () => void (shown.current = false);
  }, []);

  const ask = async () => {
    if (search === 'busy') return;
    setSearch('busy');
    try {
      setSearch({ hits: await searchOnline(query) });
    } catch (error) {
      if (error instanceof OffError) return setSearch({ failure: offText(error) });
      setSearch('idle');
      if (shown.current) showError(error);
    }
  };

  const read = async (hit: OnlineHit, open: boolean) => {
    if (reading && !reading.failure) return;
    setReading({ code: hit.code, open });
    const failure = await addOnline(hit, open, () => shown.current);
    setReading(failure ? { code: hit.code, open, failure } : undefined);
  };

  const row = (hit: OnlineHit) => {
    const mine = reading?.code === hit.code ? reading : undefined;
    return (
      <Row
        key={hit.code}
        title={hit.name}
        detail={hit.brand}
        note={mine && !mine.failure ? 'Lecture…' : hit.quantity}
        onPress={() => void read(hit, true)}
        trailing={
          !replacing && (
            <IconButton label={`Ajouter ${hit.name}`} icon="plus" tone="fill" onPress={() => void read(hit, false)} />
          )
        }
      >
        {mine?.failure && <Failure text={mine.failure} onRetry={() => void read(hit, mine.open)} />}
      </Row>
    );
  };

  if (typeof search === 'object' && 'hits' in search && search.hits.length)
    return (
      <Section title="Produits en ligne">
        <List>{search.hits.map(row)}</List>
      </Section>
    );
  return (
    <div role="status">
      {typeof search === 'string' ? (
        <List>
          <ActionRow
            label="Produits en ligne"
            icon="search"
            detail={search === 'busy' && 'Recherche…'}
            onPress={() => void ask()}
          />
        </List>
      ) : (
        <Card>
          {'failure' in search ? (
            <Failure text={search.failure} onRetry={() => void ask()} />
          ) : (
            <p>Aucun produit en ligne pour “{query}”.</p>
          )}
        </Card>
      )}
    </div>
  );
}

function Failure({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className={styles.failure}>
      <p role="status">{text}</p>
      <Button onPress={onRetry}>Réessayer</Button>
    </div>
  );
}
