import { fmtGrams } from '../../core/format.ts';
import type { Averages, Span } from '../../core/progress.ts';
import { Card, Choice, MacroBar, MacroRow, MACROS, Section } from '../kit/index.ts';
import { averageText, skippedText } from './words.ts';
import styles from './Progress.module.css';

const SPANS = [
  { value: '7', label: '7\u00a0jours' },
  { value: '30', label: '30\u00a0jours' },
  { value: '90', label: '90\u00a0jours' },
] as const;

interface AverageSectionProps {
  span: Span;
  average: Averages | null;
  onSpan: (span: Span) => void;
}

/** Les moyennes des derniers jours finis (S3). La période vaut aussi pour le diagramme du dessous. */
export function AverageSection({ span, average, onSpan }: AverageSectionProps) {
  return (
    <Section title="Moyennes par jour">
      <div className={styles.stack}>
        <Choice label="Période" options={SPANS} value={`${span}`} onChange={(value) => onSpan(Number(value) as Span)} />
        <Card>
          {average ? (
            <div className={styles.stack}>
              <p>{averageText(average)}</p>
              <MacroRow>
                {MACROS.map(({ key }) => (
                  <MacroBar key={key} macro={key} ratio={null}>
                    {fmtGrams(average[key])}
                  </MacroBar>
                ))}
              </MacroRow>
            </div>
          ) : (
            <p className={styles.quiet}>Aucun jour complet : {skippedText(span)}.</p>
          )}
        </Card>
      </div>
    </Section>
  );
}
