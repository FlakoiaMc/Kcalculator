import { Button } from '../kit/index.ts';
import { push } from '../nav.ts';
import { needsKey } from '../ai.ts';
import { holdPhoto } from '../label/photo.ts';
import styles from './Add.module.css';
import { PhotoButton } from './PhotoButton.tsx';
import { Photos } from './Photos.tsx';

/** Les autres façons d'ajouter, tant que rien n'est tapé (partie 6). Une façon de plus : un bouton de plus, la rangée passe à la ligne. */
export function Ways(target: { entryId?: number; replaceLineId?: number }) {
  const readLabel = (photo?: File) => {
    holdPhoto(photo);
    push({ name: 'label', ...target });
  };
  return (
    <div className={styles.ways}>
      <Button icon="barcode" onPress={() => push({ name: 'scanner', ...target })}>
        Code-barres
      </Button>
      {/* Une photo de repas fait une entrée, pas l'aliment d'une ligne. */}
      {!target.replaceLineId && <Photos />}
      <PhotoButton
        camera
        icon="label"
        allow={() => {
          if (!needsKey()) return false;
          if (navigator.onLine) return true;
          readLabel(); // sans réseau, la saisie à la main : la photo ne servirait à rien (I15)
          return false;
        }}
        onPhoto={readLabel}
      >
        Étiquette
      </PhotoButton>
    </div>
  );
}
