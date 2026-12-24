import { useEffect, useState } from 'react';
import type { Db } from '../../db/db.ts';
import { searchPack, type PackItem } from '../../db/pack.ts';
import { showError } from '../errors.ts';
import { useFoods } from '../foods.ts';
import { currentDb } from '../live.ts';
import { openPack, usePack } from '../pack.ts';
import { searchable } from './results.ts';

/** `foodId` : la fiche déjà recopiée, ou créée d'après l'étiquette, qui porte ce code. */
export type PackAnswer = PackItem & { foodId?: number };

/** Les réponses du pack (P12). Une fiche personnelle passe avant le produit déjà lu (P3). */
export async function packAnswers(pack: Db, db: Db, query: string): Promise<PackAnswer[]> {
  const items = (await searchPack(pack, query)).map((hit) => hit.item);
  if (!items.length) return [];
  const known = await db.all<{ code: string; id: number }>(
    `SELECT source_code AS code, id FROM food
     WHERE source IN ('personal', 'off') AND source_code IN (SELECT value FROM json_each(?)) ORDER BY source = 'personal', id DESC`,
    [JSON.stringify(items.map((item) => item.code))],
  );
  const ids = new Map(known.map(({ code, id }) => [code, id])); // le dernier gagne
  return items.map((item) => ({ ...item, foodId: ids.get(item.code) }));
}

/** Une frappe rapide ne lance qu'une recherche, et les aliments s'affichent d'abord. */
const PAUSE = 80;
const NONE: PackAnswer[] = [];

/**
 * Les produits du pack, après l'affichage des aliments. Les anciens restent en attendant les nouveaux ; `settled` : ceux-ci
 * répondent bien à `query`. Sans pack, rien.
 */
export function useProducts(query: string): { products: PackAnswer[]; settled: boolean } {
  const [answer, setAnswer] = useState({ query: '', products: NONE });
  const foods = useFoods(); // une fiche recopiée ou supprimée change la réponse
  const { state } = usePack();
  const asked = searchable(query);
  useEffect(() => {
    if (!asked) return setAnswer({ query: '', products: NONE });
    let late = false;
    const timer = setTimeout(async () => {
      try {
        const pack = await openPack();
        if (late) return;
        const products = pack ? await packAnswers(pack, currentDb(), query) : NONE;
        if (!late) setAnswer({ query, products });
      } catch (error) {
        if (late) return;
        setAnswer({ query, products: NONE });
        showError(error);
      }
    }, PAUSE);
    return () => {
      late = true;
      clearTimeout(timer);
    };
  }, [query, asked, foods, state]);
  return { products: asked ? answer.products : NONE, settled: !asked || answer.query === query };
}
