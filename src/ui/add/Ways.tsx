import { useRef } from 'react';
import { Button, Icon } from '../kit/index.ts';
import { closeSheet, openSheet, push, useNav } from '../nav.ts';
import { needsKey } from '../ai.ts';
import { holdPhoto } from '../label/photo.ts';
import { GLASSES, noteWater } from '../sport/note.ts';
import sport from '../sport/Sport.module.css';
import styles from './Add.module.css';
import { PhotoButton } from './PhotoButton.tsx';
import { Photos } from './Photos.tsx';

/** Les autres façons d'ajouter, tant que rien n'est tapé (partie 6). Une façon de plus : un bouton de plus, la rangée passe à la ligne. */
export function Ways(target: { entryId?: number; replaceLineId?: number }) {
  // Depuis une entrée ouverte, on la complète ; le sport et l'eau vont à un jour, depuis l'accueil.
  const fromHome = useNav((state) => state.layers[0]?.kind === 'sheet');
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
      {fromHome && !target.replaceLineId && <SportAndWater eating={!!target.entryId} />}
    </div>
  );
}

const DOUBLE_TAP = 400;

/** Au jour affiché (S6, S9). `eating` : une entrée est en cours, la feuille reste ouverte après un verre. */
function SportAndWater({ eating }: { eating: boolean }) {
  const day = useNav((state) => state.day);
  // Le second toucher d'un double toucher ne compte pas. Propre à cette feuille : rouverte, elle prend le verre suivant.
  const lockedUntil = useRef(0);
  const drink = (cl: number) => {
    if (performance.now() < lockedUntil.current) return;
    lockedUntil.current = performance.now() + DOUBLE_TAP;
    if (!eating) closeSheet();
    void noteWater(day, cl).catch(() => {}); // write() a déjà montré l'erreur
  };
  return (
    <>
      <Button
        icon="sport"
        onPress={() => {
          closeSheet();
          openSheet({ name: 'workout', day });
        }}
      >
        Sport
      </Button>
      <div className={sport.water} role="group" aria-label="Eau">
        <Icon name="water" />
        {GLASSES.map((cl) => (
          <Button
            key={cl}
            label={`${cl}\u00a0cl d'eau`}
            onPress={() => drink(cl)}
          >
            {cl}
            {'\u00a0'}cl
          </Button>
        ))}
      </div>
    </>
  );
}
