import { useRef } from 'react';
import { Button, Icon } from '../kit/index.ts';
import { closeSheet, openSheet, push, useNav } from '../nav.ts';
import { needsKey } from '../ai.ts';
import { holdPhoto } from '../label/photo.ts';
import { GLASSES, noteWater } from '../sport/note.ts';
import styles from './Add.module.css';
import { PhotoButton } from './PhotoButton.tsx';
import { Gallery, Photo } from './Photos.tsx';
import { Tile } from './Tile.tsx';

interface WaysProps {
  entryId?: number;
  replaceLineId?: number;
  /** « Décrire » est choisi : le champ attend une phrase. */
  describing: boolean;
  onDescribe: () => void;
}

/** Les autres façons d'ajouter, tant que rien n'est tapé (partie 6) : une tuile chacune, la photo d'abord. */
export function Ways({ describing, onDescribe, ...target }: WaysProps) {
  // Depuis une entrée ouverte, on la complète ; le sport et l'eau vont à un jour, depuis l'accueil.
  const fromHome = useNav((state) => state.layers[0]?.kind === 'sheet') && !target.replaceLineId;
  const day = useNav((state) => state.day);
  // Une photo de repas ou une phrase fait une entrée, pas l'aliment d'une ligne.
  const meals = !target.replaceLineId;
  const readLabel = (photo?: File) => {
    holdPhoto(photo);
    push({ name: 'label', ...target });
  };
  return (
    <div className={styles.ways}>
      {meals && <Photo tile="dark" />}
      <Tile icon="barcode" onPress={() => push({ name: 'scanner', ...target })}>
        Code-barres
      </Tile>
      <PhotoButton
        camera
        icon="label"
        tile="light"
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
      {meals && <Gallery tile="light" />}
      {meals && (
        <Tile icon="edit" pressed={describing} onPress={() => needsKey() && onDescribe()}>
          Décrire
        </Tile>
      )}
      {fromHome && (
        <Tile
          icon="sport"
          onPress={() => {
            closeSheet();
            openSheet({ name: 'workout', day });
          }}
        >
          Sport
        </Tile>
      )}
      {describing && (
        <p className={styles.help} role="status">
          Écris ton repas et ses quantités : l'IA trouve les aliments et leurs grammes.
        </p>
      )}
      {fromHome && <Water day={day} eating={!!target.entryId} />}
    </div>
  );
}

const DOUBLE_TAP = 400;

/** Au jour affiché (S9). `eating` : une entrée est en cours, la feuille reste ouverte après un verre. */
function Water({ day, eating }: { day: string; eating: boolean }) {
  // Le second toucher d'un double toucher ne compte pas. Propre à cette feuille : rouverte, elle prend le verre suivant.
  const lockedUntil = useRef(0);
  const drink = (cl: number) => {
    if (performance.now() < lockedUntil.current) return;
    lockedUntil.current = performance.now() + DOUBLE_TAP;
    if (!eating) closeSheet();
    void noteWater(day, cl).catch(() => {}); // write() a déjà montré l'erreur
  };
  return (
    <div className={styles.water} role="group" aria-label="Eau">
      <span className={styles.drop} data-decor>
        <Icon name="drop" />
      </span>
      {GLASSES.map((cl) => (
        <Button key={cl} label={`${cl}\u00a0cl d'eau`} onPress={() => drink(cl)}>
          {cl}
          {'\u00a0'}cl
        </Button>
      ))}
    </div>
  );
}
