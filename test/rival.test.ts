import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVELS, chooseMove, rivalMove, toCentipawns } from '../src/engine/rival.ts';
import { Stockfish, parseInfo } from '../src/engine/stockfish.ts';
import type { Line, WorkerLike } from '../src/engine/stockfish.ts';
import { START_FEN } from '../src/rules/index.ts';

const line = (move: string, value: number, kind: 'centipawns' | 'mate' = 'centipawns'): Line =>
  ({ moves: [move], score: { kind, value } });

/** Un motor de mentira que responde a cada búsqueda con las líneas dadas. */
class FakeWorker implements WorkerLike {
  onmessage: WorkerLike['onmessage'] = null;
  onerror: WorkerLike['onerror'] = null;
  readonly commands: string[] = [];
  readonly #answer: readonly string[];
  readonly #waitsForStop: boolean;

  constructor(answer: readonly string[], waitsForStop = false) {
    this.#answer = answer;
    this.#waitsForStop = waitsForStop;
  }

  postMessage(command: string): void {
    this.commands.push(command);
    if (command === 'uci') this.#say('uciok');
    if (command === 'isready') this.#say('readyok');
    if (command.startsWith('go') && !this.#waitsForStop) this.#say(...this.#answer);
    if (command === 'stop') this.#say(...this.#answer);
  }

  terminate(): void {}

  #say(...lines: readonly string[]): void {
    for (const data of lines) queueMicrotask(() => this.onmessage?.({ data } as MessageEvent<string>));
  }
}

test('se leen las valoraciones de Stockfish', () => {
  assert.deepEqual(
    parseInfo('info depth 6 seldepth 8 multipv 3 score cp -96 nodes 5 nps 4 hashfull 9 time 1 pv e2e4 e7e5'),
    { rank: 3, line: { score: { kind: 'centipawns', value: -96 }, moves: ['e2e4', 'e7e5'] } },
  );
  assert.deepEqual(parseInfo('info depth 3 score mate -2 nodes 5 pv a1a2')?.line.score, { kind: 'mate', value: -2 });
  assert.equal(parseInfo('info depth 6 multipv 1 score cp 10 lowerbound nodes 5 pv e2e4'), null);
  assert.equal(parseInfo('info string NNUE evaluation'), null);
});

test('un mate cercano vale más que uno lejano, y recibirlo tarde es mejor', () => {
  const mate = (value: number): number => toCentipawns({ kind: 'mate', value });
  assert.ok(mate(1) > mate(4) && mate(4) > 5000);
  assert.ok(mate(-4) > mate(-1) && mate(-4) < -5000);
});

test('la elección respeta la pérdida máxima y favorece lo mejor', () => {
  const lines = [line('a', 50), line('b', 20), line('c', -900)];
  const picks = Array.from({ length: 1000 }, (_, i) => chooseMove(lines, LEVELS[3], () => i / 1000));
  const count = (move: string): number => picks.filter((pick) => pick === move).length;
  assert.equal(count('c'), 0);
  assert.ok(count('a') > count('b') && count('b') > 100);
  assert.ok(picks.every((_, i) => chooseMove(lines, LEVELS[5], () => i / 1000) === 'a'));
});

test('el rival da mate en una desde el nivel 2', async () => {
  const answer = ['info depth 2 multipv 1 score mate 1 pv a1a8', 'info depth 2 multipv 2 score mate 2 pv b1b7', 'bestmove a1a8'];
  const engine = new Stockfish(() => new FakeWorker(answer));
  const position = { startFen: START_FEN, moves: Array<string>(10).fill('x') };
  assert.equal(await rivalMove(engine, 2, position, undefined, () => 0.999), 'a1a8');
  assert.equal(await rivalMove(engine, 1, position, undefined, () => 0.999), 'b1b7');
});

test('cancelar detiene la búsqueda y deja el motor listo para la siguiente', async () => {
  const worker = new FakeWorker(['info depth 1 score cp 1 pv e2e4', 'bestmove e2e4'], true);
  const engine = new Stockfish(() => worker);
  const request = { startFen: START_FEN, moves: [], limit: { depth: 5 }, lines: 1 };
  const abort = new AbortController();
  const cancelled = engine.analyse(request, abort.signal);
  const next = engine.analyse(request);
  await new Promise((resolve) => setTimeout(resolve, 5));
  abort.abort();
  await assert.rejects(cancelled, { name: 'AbortError' });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(worker.commands.filter((command) => command.startsWith('go')).length, 2);
  worker.postMessage('stop');
  assert.equal((await next)[0]?.moves[0], 'e2e4');
});

test('si el motor no arranca se avisa, y el siguiente intento crea otro', async () => {
  let attempts = 0;
  const engine = new Stockfish(() => {
    const worker = new FakeWorker(['info depth 1 score cp 1 pv e2e4', 'bestmove e2e4']);
    if (++attempts === 1) {
      worker.postMessage = () => queueMicrotask(() => worker.onerror?.({} as ErrorEvent));
    }
    return worker;
  });
  const request = { startFen: START_FEN, moves: [], limit: { depth: 1 }, lines: 1 };
  await assert.rejects(engine.analyse(request), /arrancar/);
  assert.equal((await engine.analyse(request)).length, 1);
});
