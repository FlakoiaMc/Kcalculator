import { useState } from 'react';
import { reducePhoto } from '../../ai/image.ts';
import { savePhoto } from '../../ai/photos.ts';
import { dishAddress, type Pictured } from '../../core/picture.ts';
import { PhotoButton } from '../add/PhotoButton.tsx';
import { showError } from '../errors.ts';
import { Button, pastelStyle, type Pastel } from '../kit/index.ts';
import { usePhoto } from '../photo/usePhoto.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { Plate } from '../picture/Plate.tsx';
import { usePicture } from '../picture/usePicture.ts';
import { toast } from '../toast.ts';
import styles from './Recipe.module.css';

interface RecipePictureProps {
  /** Le nom de ma photo (D12). */
  photo: string | null;
  /** Celle de la bibliothèque, si la recette en vient : la mienne passe devant. */
  address?: string | null | undefined;
  /** Le plus calorique d'abord : trois suffisent à le reconnaître. */
  foods: readonly Pictured[];
  pastel: Pastel;
  /** null : retirée. */
  onPhoto: (name: string | null) => void;
}

/** L'image d'une recette qu'on écrit, et de quoi la changer (R13). */
export function RecipePicture({ photo, address, foods, pastel, onPhoto }: RecipePictureProps) {
  const own = usePhoto(photo);
  const theirs = usePicture(address ? [dishAddress(address, 'medium')] : []);
  const plate = (photo && own) || theirs;
  const [busy, setBusy] = useState(false);
  const take = async (file: File) => {
    setBusy(true);
    try {
      const small = await reducePhoto(file).catch(() => null);
      if (small) onPhoto(await savePhoto(small));
      else toast("Cette image ne s'ouvre pas. Choisis-en une autre.");
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.picture}>
      <div className={styles.stage} style={pastelStyle(pastel)}>
        {plate ? (
          <Plate url={plate} size={152} />
        ) : (
          (foods.length ? foods.slice(0, 3) : [{ name: '' }]).map((food, i) => <FoodPicture key={i} food={food} size={foods.length > 1 ? 92 : 130} />)
        )}
      </div>
      <div className={styles.actions}>
        <PhotoButton icon="camera" disabled={busy} allow={() => true} onPhoto={(file) => void take(file)}>
          {photo ? 'Remplacer la photo' : 'Ajouter une photo'}
        </PhotoButton>
        {photo && (
          <Button icon="trash" label="Retirer la photo" onPress={() => onPhoto(null)}>
            Retirer
          </Button>
        )}
      </div>
    </div>
  );
}
