/** Mettre l'appli construite en ligne, pour de faux : de quoi éprouver le hors ligne et les mises à jour. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect } from '@playwright/test';

/** L'appli construite : ce qui part en ligne, ce qui marche sans réseau. */
export const DIST = process.env.DIST_DIR ?? 'dist';
const TYPES: Record<string, string> = {
  ...{ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' },
  ...{ '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' },
};

/** Publie la construction sur un port libre, comme GitHub Pages : on peut y poser une nouvelle version, ou tout couper. */
export async function publish() {
  const changed = new Map<string, string>();
  const server = createServer(async (request, response) => {
    const path = new URL(request.url!, 'http://localhost').pathname.replace('/kcalculator/', '') || 'index.html';
    try {
      const body = changed.get(path) ?? (await readFile(join(DIST, path)));
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((ready) => server.listen(0, 'localhost', ready));
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}/kcalculator/`,
    /** Même appli, titre différent : une version de plus en ligne. */
    async update() {
      changed.set('index.html', (await readFile(join(DIST, 'index.html'), 'utf8')).replace(/<title>.*?</, '<title>Version 2<'));
      const worker = await readFile(join(DIST, 'sw.js'), 'utf8');
      changed.set('sw.js', worker.replace(/(url: ?"index\.html", ?revision: ?")\w+/, '$1version2'));
      expect(changed.get('sw.js')).not.toBe(worker);
    },
    cut() {
      server.close();
      server.closeAllConnections();
    },
  };
}
