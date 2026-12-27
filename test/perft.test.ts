import assert from 'node:assert/strict';
import { test } from 'node:test';
import { START_FEN, applyMove, legalMoves, parseFen } from '../src/rules/index.ts';
import type { Position } from '../src/rules/index.ts';

/** Cuenta las secuencias de jugadas legales de una longitud dada. */
function perft(position: Position, depth: number): number {
  const moves = legalMoves(position);
  if (depth === 1) return moves.length;
  return moves.reduce((total, move) => total + perft(applyMove(position, move), depth - 1), 0);
}

// Recuentos publicados en https://www.chessprogramming.org/Perft_Results
const CASES: readonly (readonly [name: string, fen: string, counts: readonly number[]])[] = [
  ['posición inicial', START_FEN, [20, 400, 8902, 197281]],
  ['enroques y clavadas', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['captura al paso con jaque descubierto', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['coronaciones en jaque', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['coronación con captura', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['medio juego', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];

for (const [name, fen, counts] of CASES) {
  test(`recuento de jugadas: ${name}`, () => {
    const position = parseFen(fen);
    counts.forEach((expected, index) => assert.equal(perft(position, index + 1), expected));
  });
}
