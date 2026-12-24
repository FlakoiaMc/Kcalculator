import { fmt } from '../../core/format.ts';
import { Row } from '../kit/index.ts';
import { usePack } from '../pack.ts';

/** Les produits qui se scannent et se cherchent sans réseau (P11). Une rangée, dans une List. */
export function PackRow() {
  const { state, products } = usePack();
  return state === 'ready' ? (
    <Row title={`${fmt(products)} produits hors ligne`} icon="barcode" />
  ) : (
    <Row title="Produits hors ligne" icon="barcode" detail={state === 'loading' ? 'En cours' : 'Dès que tu auras du réseau'} />
  );
}
