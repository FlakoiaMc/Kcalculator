import { fmt } from '../../core/format.ts';
import { List, Row, Section } from '../kit/index.ts';
import { usePack } from '../pack.ts';

/** Les produits qui se scannent et se cherchent sans réseau (P11). */
export function PackSection() {
  const { state, products } = usePack();
  return (
    <Section title="Produits">
      <List>
        {state === 'ready' ? (
          <Row title={`${fmt(products)} produits hors ligne`} />
        ) : (
          <Row title="Produits hors ligne" detail={state === 'loading' ? 'En cours' : 'Dès que tu auras du réseau'} />
        )}
      </List>
    </Section>
  );
}
