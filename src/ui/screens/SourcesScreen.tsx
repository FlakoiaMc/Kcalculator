import { useState, type MouseEvent, type ReactNode } from 'react';
import { GUIDES } from '../../core/guides.ts';
import { Card, Screen, Section } from '../kit/index.ts';
import styles from '../settings/settings.module.css';
import { CiqualVersion } from '../settings/VersionSection.tsx';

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

const FILE = `${import.meta.env.BASE_URL}licences.txt`;

/**
 * Le texte s'ouvre sous le lien : installée, l'appli n'a pas de bouton retour sur un fichier à elle.
 */
function Licences() {
  const [text, setText] = useState('');
  const open = async (event: MouseEvent) => {
    event.preventDefault();
    if (text) return setText('');
    try {
      const response = await fetch(FILE);
      if (!response.ok) throw new Error();
      setText(await response.text());
    } catch {
      setText('Pas de réseau. Les licences se liront à la prochaine connexion.');
    }
  };
  return (
    <>
      <a className={styles.link} href={FILE} aria-expanded={!!text} onClick={(event) => void open(event)}>
        Licences des bibliothèques
      </a>
      <div role="status" className={styles.quiet} style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere', fontSize: '0.875rem' }}>
        {text}
      </div>
    </>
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
            <CiqualVersion />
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
      <Source
        title="Repères"
        text={
          <>
            <p>
              Fibres, {GUIDES.fiber.grams}&nbsp;g, et sucres, {GUIDES.sugars.grams}&nbsp;g au plus hors lactose : Anses, 2016,
              pour un adulte.
            </p>
            <p>Sel, moins de {GUIDES.salt.grams}&nbsp;g : Organisation mondiale de la santé (OMS).</p>
            <p>Sports : Compendium of Physical Activities, 2024.</p>
          </>
        }
        links={
          <>
            <Link to="https://www.anses.fr">Site de l'Anses</Link>
            <Link to="https://www.who.int/fr">Site de l'OMS</Link>
            <Link to="https://pacompendium.com">Site du Compendium</Link>
          </>
        }
      />
      <Source
        title="Code"
        text={
          <>
            <p>React, Zod, Zustand, zxing-wasm et Workbox, sous licence MIT.</p>
            <p>zxing-cpp et SQLite Wasm, sous licence Apache 2.0. SQLite, dans le domaine public.</p>
          </>
        }
        links={<Licences />}
      />
    </Screen>
  );
}
