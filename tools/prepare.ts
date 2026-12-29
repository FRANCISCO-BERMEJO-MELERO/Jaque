/** Copia Stockfish y su licencia a public/, que no se guardan en el repositorio. Se ejecuta solo antes de arrancar y de compilar. */
import { copyFileSync, mkdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
mkdirSync(new URL('public/stockfish/', root), { recursive: true });
for (const file of ['bin/stockfish-19-lite-single.js', 'bin/stockfish-19-lite-single.wasm', 'Copying.txt']) {
  copyFileSync(new URL(`node_modules/stockfish/${file}`, root), new URL(`public/stockfish/${file.replace('bin/', '')}`, root));
}
