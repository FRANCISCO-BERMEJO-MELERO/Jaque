import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, describeResult, openGame, resultOf, undoCount, updateGame } from '../src/games/record.ts';
import type { NewGame } from '../src/games/record.ts';
import { Game, formatFen, parseSan } from '../src/rules/index.ts';

const DUO: NewGame = { mode: 'duo', color: 'w', level: null, names: { w: 'Ana', b: 'Luis' } };

test('una partida guardada con enroques, captura al paso y coronación se reabre igual', () => {
  const game = new Game();
  let saved = createGame(DUO);
  for (const san of 'e4 Nf6 e5 d5 exd6 g6 dxc7 Bg7 cxd8=N O-O Nf3 Rxd8 Be2 Nc6 O-O'.split(' ')) {
    game.play(parseSan(game.position, san));
    saved = updateGame(saved, game, 1200.4);
  }
  // Lo que se lee de la base de datos es una copia, no el mismo objeto.
  const again = openGame(structuredClone(saved));
  assert.equal(formatFen(again.position), formatFen(game.position));
  assert.deepEqual(saved.times, Array(15).fill(1200));
  assert.equal(saved.result, null);
});

test('una partida empezada desde otra posición conserva esa posición', () => {
  const startFen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
  const game = new Game(startFen);
  game.play(parseSan(game.position, 'e4'));
  const saved = updateGame(createGame({ ...DUO, startFen }), game, 10);
  assert.equal(formatFen(openGame(saved).position), formatFen(game.position));
});

test('el final queda guardado y al deshacer se borra', () => {
  const game = Game.replay('f3 e5 g4 Qh4#'.split(' '));
  const ended = updateGame(createGame(DUO), game, 5);
  assert.deepEqual(ended.result, { winner: 'b', reason: 'checkmate' });
  assert.equal(describeResult(ended.result!, ended.names).title, 'Gana Luis');
  assert.equal(describeResult(ended.result!, { w: 'Tú', b: 'Tú' }).title, 'Has ganado');
  game.undo();
  const reopened = updateGame(ended, game);
  assert.equal(reopened.result, null);
  assert.equal(reopened.moves.length, 3);
  assert.equal(resultOf(new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))?.winner, null);
});

test('deshacer devuelve el turno a quien lo pide', () => {
  const after = (moves: string): Game => Game.replay(moves.split(' ').filter(Boolean));
  assert.equal(undoCount({ mode: 'duo', color: 'w' }, after('e4 e5')), 1);
  assert.equal(undoCount({ mode: 'duo', color: 'w' }, after('')), 0);
  assert.equal(undoCount({ mode: 'rival', color: 'w' }, after('e4 e5')), 2);
  // La máquina todavía piensa: solo se retira la jugada propia.
  assert.equal(undoCount({ mode: 'rival', color: 'w' }, after('e4 e5 d4')), 1);
  // Con negras, la primera jugada de la máquina no se puede deshacer.
  assert.equal(undoCount({ mode: 'rival', color: 'b' }, after('e4')), 0);
  assert.equal(undoCount({ mode: 'rival', color: 'b' }, after('e4 e5 d4')), 2);
});
