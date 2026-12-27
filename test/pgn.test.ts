import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, formatFen, formatPgn, parseFen, parsePgn, positionKey } from '../src/rules/index.ts';

test('el PGN sobrevive a la ida y la vuelta', () => {
  const game = Game.replay('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'.split(' '));
  const pgn = formatPgn(game, { White: 'Fran', Black: 'Nivel "2"' });
  assert.match(pgn, /^\[Event "\?"\]\n/);
  assert.match(pgn, /\[Black "Nivel \\"2\\""\]/);
  assert.match(pgn, /\n\n1\. e4 e5 2\. Bc4 Nc6 3\. Qh5 Nf6 4\. Qxf7# 1-0\n$/);
  const read = parsePgn(pgn);
  assert.equal(read.tags['Black'], 'Nivel "2"');
  assert.deepEqual(read.game.moves, game.moves);
});

test('una partida puede empezar en otra posición y con negras', () => {
  const fen = '4k3/8/8/8/8/8/4K3/R7 b - - 3 40';
  const pgn = formatPgn(Game.replay(['Kd7', 'Ra7+'], fen), { Result: '1-0' });
  assert.match(pgn, /\[SetUp "1"\]\n\[FEN "4k3/);
  assert.match(pgn, /40\.\.\. Kd7 41\. Ra7\+ 1-0/);
  const { game } = parsePgn(pgn);
  assert.equal(formatFen(game.positions[0]!), fen);
  assert.equal(game.moves.length, 2);
});

test('se pasan por alto comentarios, variantes y símbolos', () => {
  const { game } = parsePgn(`[Event "Prueba"]
% línea ignorada
1.e4 {bueno (muy)} e5 $1 2. Nf3! (2. f4 exf4 (2... d5) 3. Nf3) 2... Nc6 ; hasta el final
3. Bb5 a6?! 4. 0-0 ! *`);
  assert.deepEqual(game.notation(), ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'O-O']);
});

test('una partida real puede seguir tras la triple repetición', () => {
  const shuffle = 'Nf3 Nf6 Ng1 Ng8 '.repeat(2).trim().split(' ');
  const game = Game.replay([...shuffle, 'e4']);
  assert.equal(game.moves.length, 9);
  assert.equal(game.status.kind, 'playing');
});

test('se rechazan los PGN defectuosos', () => {
  for (const pgn of ['1. e5', '1. e4 (1. d4', '1. e4 )', '1. e4 {sin cerrar', '1. e4 * 1. d4 *']) {
    assert.throws(() => parsePgn(pgn), Error, pgn);
  }
});

test('las líneas largas se parten antes de 80 caracteres', () => {
  const game = Game.replay('Nf3 Nf6 Nc3 Nc6 Ng1 Ng8 Nb1 Nb8 '.repeat(5).trim().split(' '));
  const pgn = formatPgn(game);
  assert.ok(pgn.split('\n').every((line) => line.length < 80));
  assert.equal(parsePgn(pgn).game.moves.length, 40);
});

test('la clave de posición reconoce transposiciones', () => {
  const key = (sans: string): string => positionKey(Game.replay(sans.split(' ')).position);
  assert.equal(key('d4 Nf6 c4 e6'), key('c4 e6 d4 Nf6'));
  assert.notEqual(key('e4 e5'), key('e4 c5'));
  // La captura al paso cuenta solo si es legal.
  assert.equal(key('e4'), positionKey(parseFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')));
  const possible = 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3';
  assert.notEqual(positionKey(parseFen(possible)), positionKey(parseFen(possible.replace('f6', '-'))));
});
