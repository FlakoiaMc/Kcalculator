import type { DayTotal } from '../../core/types.ts';
import { MINORS, StatCard, StatRow } from '../kit/index.ts';
import { guideFigure } from './amounts.ts';

/** Page 2 : fibres, sucres et sel du jour (J23). `pending` : repas en attente, une ligne inconnue chacun (J19). */
export function Nutrients({ total, lines, pending }: { total: DayTotal | null; lines: number; pending: number }) {
  return (
    <StatRow>
      {MINORS.map(({ key, label }) => {
        const unknown = (total?.[`${key}_unknown`] ?? 0) + pending;
        return <StatCard key={key} label={label} {...guideFigure(key, total?.[key] ?? 0, unknown, lines + pending)} tone="guide" icon={key} />;
      })}
    </StatRow>
  );
}
