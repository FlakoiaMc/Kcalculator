import { hasKey } from '../../ai/key.ts';
import { holdPhoto } from '../label/photo.ts';
import { push } from '../nav.ts';
import styles from './Add.module.css';
import { PhotoButton } from './PhotoButton.tsx';
import { Gallery, Photo } from './Photos.tsx';
import { Tile } from './Tile.tsx';

interface WaysProps {
  entryId?: number;
  replaceLineId?: number;
  onDescribe: () => void;
}

/** Les autres façons d'ajouter, tant que rien n'est tapé (partie 6) : une tuile chacune, la photo d'abord. */
export function Ways({ onDescribe, ...target }: WaysProps) {
  // Une photo de repas ou une phrase fait une entrée, pas l'aliment d'une ligne.
  const meals = !target.replaceLineId;
  const readLabel = (photo?: File) => {
    holdPhoto(photo);
    push({ name: 'label', ...target });
  };
  return (
    <div className={styles.ways}>
      {meals && <Photo tile={{ tone: 'peach', wide: true }} />}
      <Tile icon="barcode" tone="lavender" onPress={() => push({ name: 'scanner', ...target })}>
        Code-barres
      </Tile>
      <PhotoButton
        camera
        icon="label"
        tile={{ tone: 'butter' }}
        allow={() => {
          if (hasKey() && navigator.onLine) return true;
          readLabel(); // sans clé ou sans réseau, la saisie à la main : la photo ne servirait à rien (I15)
          return false;
        }}
        onPhoto={readLabel}
      >
        Étiquette
      </PhotoButton>
      {meals && <Gallery tile={{ tone: 'sage' }} />}
      {meals && (
        <Tile icon="edit" tone="rose" onPress={onDescribe}>
          Décrire
        </Tile>
      )}
    </div>
  );
}
