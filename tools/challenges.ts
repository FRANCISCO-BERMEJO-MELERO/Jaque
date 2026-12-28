/**
 * Genera src/challenges/levels.ts a partir de la base de problemas de Lichess (CC0). Solo hace falta para cambiar los retos.
 * No hace falta la base entera: con sus primeras 700.000 filas sobra.
 *
 *   node tools/challenges.ts lichess_db_puzzle.csv
 */
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { PER_WORLD, WORLDS } from '../src/challenges/challenges.ts';
import { Game, parseUci } from '../src/rules/index.ts';
import type { PieceType } from '../src/rules/index.ts';

/** Qué entra en cada mundo: temas de Lichess, jugadas propias y dificultad del primero y del penúltimo. */
const RULES: readonly { readonly themes: readonly string[]; readonly own: readonly number[]; readonly from: number; readonly to: number; readonly mate: boolean }[] = [
  { themes: ['mateIn1'], own: [1], from: 500, to: 850, mate: true },
  { themes: ['fork'], own: [2], from: 750, to: 1100, mate: false },
  { themes: ['pin', 'skewer'], own: [2], from: 950, to: 1300, mate: false },
  { themes: ['mateIn2'], own: [2], from: 1150, to: 1550, mate: true },
  { themes: ['sacrifice', 'discoveredAttack'], own: [2, 3], from: 1400, to: 1850, mate: false },
  { themes: ['mateIn3'], own: [3], from: 1700, to: 2250, mate: true },
];
/** Lo que el último de cada mundo pasa del penúltimo. */
const BOSS = 120;

interface Puzzle { id: string; fen: string; moves: string[]; rating: number; plays: number; piece: PieceType; white: boolean }

const file = process.argv[2];
if (!file) throw new Error('Falta el fichero CSV de problemas');
if (RULES.length !== WORLDS.length) throw new Error('Cada mundo necesita su regla');
const pools: Puzzle[][] = RULES.map(() => []);

for await (const row of createInterface({ input: createReadStream(file) })) {
  const [id = '', fen = '', line = '', rating, deviation, popularity, plays, tags = ''] = row.split(',');
  // Muy jugados, bien valorados y con la dificultad asentada.
  if (!(Number(popularity) >= 85 && Number(plays) >= 1000 && Number(deviation) <= 90)) continue;
  const themes = tags.split(' ');
  const moves = line.split(' ');
  const at = RULES.findIndex((rule) => rule.themes.some((theme) => themes.includes(theme)) && rule.own.includes(moves.length / 2) && rule.mate === themes.includes('mate'));
  if (at < 0 || Number(rating) < RULES[at]!.from - 60 || Number(rating) > RULES[at]!.to + BOSS + 60) continue;
  const game = new Game(fen);
  for (const uci of moves) game.play(parseUci(game.position, uci));
  if (RULES[at]!.mate !== (game.status.kind === 'checkmate')) continue;
  const before = game.positions[1]!;
  pools[at]!.push({ id, fen, moves, rating: Number(rating), plays: Number(plays), piece: before.board[parseUci(before, moves[1]!).from]!.type, white: before.turn === 'w' });
}

const rows = RULES.flatMap(({ from, to }, world) => {
  const chosen: Puzzle[] = [];
  for (let i = 0; i < PER_WORLD; i++) {
    const target = i === PER_WORLD - 1 ? to + BOSS : from + (to - from) * i / (PER_WORLD - 2);
    const near = pools[world]!.filter((one) => !chosen.includes(one) && Math.abs(one.rating - target) <= 20);
    // Se turnan los colores y, si se puede, no mueve la misma figura que en los dos anteriores.
    const recent = chosen.slice(-2).map(({ piece }) => piece);
    const turn = near.filter(({ white }) => white === (i % 2 === 0));
    const fresh = turn.filter(({ piece }) => !recent.includes(piece));
    const [best] = [fresh, turn, near].find((list) => list.length > 0)?.sort((a, b) => b.plays - a.plays) ?? [];
    if (!best) throw new Error(`Mundo ${world + 1}: no hay ningún problema de unos ${target} puntos`);
    chosen.push(best);
  }
  console.log(WORLDS[world]!.name, pools[world]!.length, chosen.map(({ rating, piece }) => `${piece}${rating}`).join(' '));
  return chosen.map(({ id, fen, moves }) => [id, fen, moves.join(' ')].join('\t'));
});
writeFileSync(new URL('../src/challenges/levels.ts', import.meta.url), `// Generado por tools/challenges.ts a partir de https://database.lichess.org/#puzzles (CC0).
// Identificador, posición y jugadas en UCI, separados por tabuladores. Empieza moviendo el rival.
export default \`${rows.join('\n')}\`;
`);
