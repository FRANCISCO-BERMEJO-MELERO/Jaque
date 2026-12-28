import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OwnEngine, nameOf, scoreText } from '../src/engine/own.ts';
import { Stockfish } from '../src/engine/stockfish.ts';
import type { WorkerLike } from '../src/engine/stockfish.ts';
import { speak } from '../src/engine/uci.ts';
import { START_FEN, applyMove, legalMoves, parseFen, toUci } from '../src/rules/index.ts';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';

function count(engine: OwnEngine, depth: number): number {
  const moves = engine.legal();
  if (depth === 1) return moves.length;
  return moves.reduce((total, move) => {
    engine.play(move);
    const below = count(engine, depth - 1);
    engine.undo();
    return total + below;
  }, 0);
}

test('el motor propio encuentra las mismas jugadas que los recuentos publicados', () => {
  const engine = new OwnEngine();
  for (const [fen, depth, total] of [
    [START_FEN, 3, 8902], [KIWIPETE, 3, 97862], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
  ] as const) {
    engine.load(parseFen(fen));
    assert.equal(count(engine, depth), total, fen);
  }
});

test('tras cada jugada coincide con las reglas', () => {
  const engine = new OwnEngine();
  let position = parseFen(KIWIPETE);
  engine.load(position);
  for (let ply = 0; ply < 60; ply++) {
    const names = legalMoves(position).map(toUci).sort();
    assert.deepEqual(engine.legal().map(nameOf).sort(), names);
    if (names.length === 0) break;
    const name = names[ply * 7 % names.length]!;
    engine.play(engine.legal().find((move) => nameOf(move) === name)!);
    position = applyMove(position, legalMoves(position).find((move) => toUci(move) === name)!);
  }
});

/** Lo que responde a fondo fijo, para no depender del reloj. */
function answer(fen: string, depth: number): { score: string; line: string[] } {
  const engine = new OwnEngine();
  engine.load(parseFen(fen));
  const { score, line } = [...engine.think(depth, 60_000, 1)].at(-1)![0]!;
  return { score: scoreText(score), line: line.map(nameOf) };
}

test('ve mates, damas colgadas y ahogados', () => {
  assert.equal(answer('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 3).score, 'mate 1');
  assert.equal(answer('7k/8/5K2/8/8/8/6R1/8 w - - 0 1', 5).score, 'mate 2');
  assert.equal(answer('4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1', 4).line[0], 'e3d5');
  // Con un peón de más, solo hay ahogado o perder el peón: son tablas.
  assert.ok(Math.abs(Number(answer('4k3/4P3/3K4/8/8/8/8/8 w - - 0 1', 6).score.split(' ')[1])) <= 20);
});

test('la clase Stockfish puede hablar con él, y se deja parar', async () => {
  const worker = (): WorkerLike => {
    const one = { terminate() {} } as WorkerLike;
    const receive = speak((text) => one.onmessage?.({ data: text } as MessageEvent<string>));
    one.postMessage = (command: string) => { queueMicrotask(() => receive(command)); };
    return one;
  };
  const engine = new Stockfish(worker);
  const lines = await engine.analyse({ startFen: START_FEN, moves: ['e2e4', 'e7e5'], limit: { depth: 3 }, lines: 3 });
  assert.equal(lines.length, 3);
  assert.equal(new Set(lines.map(({ moves }) => moves[0])).size, 3);
  const cancel = new AbortController();
  const long = engine.analyse({ startFen: START_FEN, moves: [], limit: { milliseconds: 60_000 }, lines: 1 }, cancel.signal);
  setTimeout(() => cancel.abort(), 50);
  await assert.rejects(long);
});
