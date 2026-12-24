/** Les fichiers de Ciqual 2025, gardés dans un cache et contrôlés à chaque lecture (A1). */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Source {
  name: string;
  md5: string;
}

export const SOURCES = {
  foods: { name: 'alim_2025_11_03.xml', md5: '8e1171d63cee4b6010cfce25dd29243d' },
  groups: { name: 'alim_grp_2025_11_03.xml', md5: 'c31aeea90349c3aab86f98ef5f4f10da' },
  constituents: { name: 'const_2025_11_03.xml', md5: 'd8f2f25fdacb887bc993a6eeaf80f203' },
  compositions: { name: 'compo_2025_11_03.xml', md5: '2da725585946434df320d8041631998b' },
};

const SITE = 'https://zenodo.org/records/17550133/files/';

async function download(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} : réponse ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

export async function load({ name, md5 }: Source, folder: string, site = SITE): Promise<Uint8Array> {
  const path = join(folder, name);
  const cached = existsSync(path);
  const bytes = cached ? readFileSync(path) : await download(`${site}${name}?download=1`);
  const found = createHash('md5').update(bytes).digest('hex');
  if (found !== md5)
    throw new Error(`${cached ? path : name} : MD5 ${found} au lieu de ${md5}, ${bytes.length} octets lus`);
  if (!cached) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(path, bytes);
  }
  return bytes;
}
