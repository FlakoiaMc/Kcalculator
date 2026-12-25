import { useEffect, useState } from 'react';
import { AiError } from '../../ai/client.ts';
import { useHasKey } from '../../ai/key.ts';
import { translateSteps, translationText } from '../../ai/translate.ts';
import type { FodmapChange } from '../../core/fodmap.ts';
import type { Meal } from '../../recipes/library.ts';
import { keptSteps, stepsOf } from '../../recipes/steps.ts';
import { useOnline } from '../entry/online.ts';
import { Button, Icon } from '../kit/index.ts';
import { goTab } from '../nav.ts';
import styles from './Dish.module.css';
import { changesText, siteOf } from './shown.ts';

export interface Translation {
  /** undefined : pas encore cherchée ; null : à faire. */
  french: readonly string[] | null | undefined;
  /** Pourquoi elle n'est pas là ; vide : elle vient. */
  missing: string;
  /** Ce qui la ferait venir. */
  cure: 'key' | 'retry' | null;
  retry: () => void;
}

/**
 * Les étapes d'une recette de la bibliothèque, en français (R14). `open` : l'onglet « Étapes » est ouvert, c'est lui qui la demande. À
 * appeler par la fiche : passer aux ingrédients pendant l'attente ne la redemande pas.
 */
export function useTranslation(meal: Meal | undefined, open: boolean): Translation {
  const [french, setFrench] = useState<readonly string[] | null>();
  const [failure, setFailure] = useState<unknown>();
  const [key, online] = [useHasKey(), useOnline()];
  useEffect(() => {
    if (!meal) return;
    let gone = false;
    void keptSteps(meal.id, meal.steps).then((kept) => !gone && setFrench(kept));
    return () => void (gone = true);
  }, [meal]);

  const wanted = open && french === null && key && online && !failure;
  useEffect(() => {
    if (!meal || !wanted) return;
    let gone = false;
    translateSteps(meal.id, meal.steps).then(
      (steps) => !gone && setFrench(steps),
      (error: unknown) => !gone && setFailure(error),
    );
    return () => void (gone = true);
  }, [meal, wanted]);

  // Coupée par le réseau, ou par iOS quand l'appli passe derrière, elle repart au retour.
  useEffect(() => {
    const listening = new AbortController();
    const back = () => !document.hidden && setFailure((error: unknown) => (error instanceof AiError && error.reason === 'offline' ? undefined : error));
    document.addEventListener('visibilitychange', back, listening);
    window.addEventListener('online', back, listening);
    return () => listening.abort();
  }, []);

  const retry = () => setFailure(undefined);
  if (!key) return { french, missing: 'Avec ta clé Claude, elles se traduisent.', cure: 'key', retry };
  if (!online) return { french, missing: 'Avec du réseau, elles se traduisent.', cure: null, retry };
  if (failure) return { french, missing: translationText(failure), cure: 'retry', retry };
  return { french, missing: '', cure: null, retry };
}

/** Dans la version low FODMAP : son texte dit encore d'ajouter l'ail et l'oignon (R17). */
const Original = ({ changes }: { changes: readonly FodmapChange[] }) =>
  changes.length > 0 && <p className={styles.note}>Étapes de la recette d'origine. {changesText(changes)}</p>;

interface StepsProps {
  meal: Meal;
  translation: Translation;
  /** Ce qui change dans la version low FODMAP ; rien, dans l'originale. */
  changes?: readonly FodmapChange[];
}

/** L'onglet « Étapes » : en français, ou en anglais en disant pourquoi. */
export function Steps({ meal, translation: { french, missing, cure, retry }, changes = [] }: StepsProps) {
  if (french === undefined) return null; // le Cache répond en un instant : pas d'anglais qui passe en éclair
  return (
    <>
      {french === null && (
        <div className={styles.language}>
          <p className={styles.note} role="status">
            {missing ? `En anglais. ${missing}` : 'Traduction en cours'}
          </p>
          {cure === 'key' && (
            <Button small onPress={() => goTab('settings')}>
              Ouvrir Réglages
            </Button>
          )}
          {cure === 'retry' && (
            <Button small onPress={retry}>
              Réessayer
            </Button>
          )}
        </div>
      )}
      <Original changes={changes} />
      <ol className={styles.steps} lang={french ? 'fr' : 'en'} aria-label="Étapes">
        {(french ?? stepsOf(meal.steps)).map((step, i) => (
          <li key={i}>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Celles d'un lien ne se recopient pas : la page les a (R13). */
export const PageSteps = ({ page, changes = [] }: { page: string; changes?: readonly FodmapChange[] }) => (
  <>
    <Original changes={changes} />
    <a className={styles.page} href={page} target="_blank" rel="noopener">
      Voir les étapes sur {siteOf(page)}
      <Icon name="next" size="1rem" />
    </a>
  </>
);
