/**
 * Genera src/openings/lines.ts a partir del catálogo de Lichess (CC0) y valora cada línea con Stockfish completo.
 * Solo hace falta si cambia el catálogo: tarda unos cinco minutos.
 *
 *   node tools/openings.ts carpeta-con-los-tsv
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Stockfish } from '../src/engine/stockfish.ts';
import type { WorkerLike } from '../src/engine/stockfish.ts';
import { winChance } from '../src/review/review.ts';
import { START_FEN, parsePgn, toUci } from '../src/rules/index.ts';

const ENGINES = 6;
const folder = process.argv[2];
if (!folder) throw new Error('Falta la carpeta con a.tsv, b.tsv, c.tsv, d.tsv y e.tsv');

const program = fileURLToPath(new URL('../node_modules/stockfish/bin/stockfish-19-single.js', import.meta.url));
const startEngine = (): WorkerLike => {
  const child = spawn(process.execPath, [program]);
  const worker: WorkerLike = {
    onmessage: null, onerror: null,
    postMessage: (command) => { child.stdin.write(`${command}\n`); },
    terminate: () => { child.kill(); },
  };
  let rest = '';
  child.stdout.on('data', (data) => {
    const lines = (rest + String(data)).split(/\r?\n/);
    rest = lines.pop() ?? '';
    for (const line of lines) worker.onmessage?.({ data: line } as MessageEvent<string>);
  });
  workers.push(worker);
  return worker;
};
const workers: WorkerLike[] = [];

const entries = ['a', 'b', 'c', 'd', 'e'].flatMap((letter) => readFileSync(`${folder}/${letter}.tsv`, 'utf8').trim().split(/\r?\n/).slice(1))
  .map((row) => row.split('\t') as [string, string, string]);
const rows: string[] = [];
let next = 0;
await Promise.all(Array.from({ length: ENGINES }, async () => {
  const engine = new Stockfish(startEngine);
  while (next < entries.length) {
    const at = next++;
    const [eco, name, pgn] = entries[at]!;
    const { game } = parsePgn(pgn);
    const over = game.status.kind === 'checkmate';
    const [line] = over ? [] : await engine.analyse({ startFen: START_FEN, moves: game.moves.map(toUci), limit: { milliseconds: 500 }, lines: 1 });
    const mover = line ? winChance(line.score) : 0;
    const white = Math.round(game.position.turn === 'w' ? mover : 100 - mover);
    rows[at] = [eco, name, game.notation('en').join(' '), white].join('\t');
  }
}));
for (const worker of workers) worker.terminate();
writeFileSync(new URL('../src/openings/lines.ts', import.meta.url), `// Generado por tools/openings.ts a partir de https://github.com/lichess-org/chess-openings (CC0).
// Código ECO, nombre, jugadas y probabilidad de que ganen las blancas, separados por tabuladores.
export default \`${rows.join('\n')}\`;
`);
console.log(`${rows.length} líneas`);
