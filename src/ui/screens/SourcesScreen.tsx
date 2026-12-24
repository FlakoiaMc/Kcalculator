import type { ReactNode } from 'react';
import { Card, Screen, Section } from '../kit/index.ts';
import styles from '../settings/settings.module.css';

/** Hors de l'appli : Safari s'ouvre par-dessus, l'écran reste. */
function Link({ to, children }: { to: string; children: string }) {
  return (
    <a className={styles.link} href={to} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

function Source({ title, text, links }: { title: string; text: ReactNode; links: ReactNode }) {
  return (
    <Section title={title}>
      <Card>
        <div className={styles.text}>{text}</div>
        <div className={styles.links}>{links}</div>
      </Card>
    </Section>
  );
}

/** D'où viennent les valeurs, et sous quelles licences (D8). */
export function SourcesScreen() {
  return (
    <Screen title="Sources">
      <Source
        title="Aliments"
        text={
          <>
            <p>Anses. 2025. Ciqual French food composition table 2025. doi:10.5281/zenodo.17550133</p>
            <p className={styles.quiet}>
              KCalculator en garde sept valeurs pour 100&nbsp;g et y ajoute des mesures de ménage.
            </p>
          </>
        }
        links={
          <>
            <Link to="https://doi.org/10.5281/zenodo.17550133">Table Ciqual 2025</Link>
            <Link to="https://creativecommons.org/licenses/by/4.0/deed.fr">Licence CC BY 4.0</Link>
          </>
        }
      />
      <Source
        title="Produits"
        text={<p>Open Food Facts, base de produits ouverte, remplie par ses contributeurs.</p>}
        links={
          <>
            <Link to="https://fr.openfoodfacts.org">Site d'Open Food Facts</Link>
            <Link to="https://opendatacommons.org/licenses/odbl/1-0/">Licence ODbL</Link>
          </>
        }
      />
    </Screen>
  );
}
