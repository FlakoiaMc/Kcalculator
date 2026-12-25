/** Une copie du dernier enregistrement, avec les seuls fichiers qu'on nomme pris sur le disque : à plusieurs dans un dossier, chacun essaie les siens. */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** `mine` : fichiers ou dossiers, depuis la racine ; effacé du disque, l'un d'eux l'est aussi de la copie. `again` : la copie d'avant ressert. */
export function copyWith(mine: readonly string[], to: string, again = false): string {
  const copy = resolve(to);
  if (!again) {
    rmSync(copy, { recursive: true, force: true, maxRetries: 5 });
    mkdirSync(copy, { recursive: true });
    execFileSync('git', ['--work-tree', copy, 'checkout', 'HEAD', '--', '.'], { env: { ...process.env, GIT_INDEX_FILE: join(copy, '.index') } });
  }
  for (const path of mine) {
    rmSync(join(copy, path), { recursive: true, force: true });
    if (!existsSync(path)) continue;
    mkdirSync(dirname(join(copy, path)), { recursive: true });
    cpSync(path, join(copy, path), { recursive: true });
  }
  return copy;
}
