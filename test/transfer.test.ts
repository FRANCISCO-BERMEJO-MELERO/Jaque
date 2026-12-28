import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, resign } from '../src/games/record.ts';
import type { SavedGame } from '../src/games/record.ts';
import { allToPgn, merge, readBackup, toBackup, toPgn } from '../src/games/transfer.ts';
import { EMPTY, addLines, passEnding } from '../src/games/study.ts';
import type { Mark } from '../src/review/review.ts';
import { parsePgn } from '../src/rules/index.ts';

const mark: Mark = { verdict: 'mistake', comment: 'x', chance: 40, loss: 15, best: 'd2d4' };
const one = (id: string, moves: string, more: object = {}): SavedGame => ({
  ...createGame({ mode: 'rival', color: 'w', level: 2, names: { w: 'Tú', b: 'Stockfish' } }), id, created: 1_700_000_000_000, moves: moves.split(' ').filter(Boolean), ...more,
});

test('una partida abandonada se exporta con su resultado, y todas en un fichero', () => {
  const lost = one('a', 'e4 e5', { result: resign('w') });
  const { tags, game } = parsePgn(toPgn(lost));
  assert.deepEqual([tags['White'], tags['Result'], tags['Date'], game.moves.length], ['Tú', '0-1', '2023.11.14', 2]);
  assert.equal(allToPgn([lost, one('rota', 'Zz9'), one('b', 'd4')]).match(/\[Event /g)?.length, 2);
});

test('la copia sobrevive a la ida y la vuelta, e importarla dos veces no cambia nada', () => {
  const games = [one('a', 'e4 e5', { result: resign('b'), marks: [mark, null], solved: [0], rated: true }), one('b', 'd4')];
  const { games: read, damaged } = readBackup(toBackup(games, EMPTY));
  assert.deepEqual([read, damaged], [games, 0]);
  const first = merge([], read);
  assert.deepEqual([first.added, first.changed.length], [2, 2]);
  const second = merge(first.changed, read);
  assert.deepEqual([second.added, second.changed.length], [0, 0]);
});

test('al juntar manda la partida que llegó más lejos y no se pierde lo repasado', () => {
  const longer = merge([one('a', 'e4')], [one('a', 'e4 e5 Nf3')]);
  assert.deepEqual([longer.added, longer.changed[0]?.moves.length], [0, 3]);
  assert.equal(merge([one('a', 'e4 e5', { result: resign('w') })], [one('a', 'e4 e5 Nf3')]).changed.length, 0);
  const [joined] = merge([one('a', 'e4 e5', { marks: [mark, null], solved: [0] })], [one('a', 'e4 e5', { marks: [mark, mark], solved: [1] })]).changed;
  assert.deepEqual([joined?.marks, joined?.solved], [[mark, mark], [0, 1]]);
});

test('no se acepta cualquier cosa', () => {
  // Las copias anteriores no traían lo estudiado.
  assert.deepEqual(readBackup('{"app":"jaque","version":1,"games":[]}').study, EMPTY);
  const study = passEnding(addLines(EMPTY, [{ moves: ['e4', 'e5'], color: 'b' }], '2026-01-01'), 'dama', 8);
  assert.deepEqual(readBackup(toBackup([], study)).study, study);
  assert.throws(() => readBackup('hola'), /no es una copia/);
  assert.throws(() => readBackup('{"app":"otra","games":[]}'), /no es una copia/);
  assert.throws(() => readBackup('{"app":"jaque","version":9,"games":[]}'), /otra versión/);
  const bad = [one('"><b>', 'e4'), one('b', 'e5'), { ...one('c', 'e4'), level: 9 }, null, { ...one('d', 'e4'), result: { winner: 'x', reason: 'checkmate' } }, one('e', 'e4', { marks: [{ ...mark, best: '<b>' }] })];
  const { games, damaged } = readBackup(JSON.stringify({ app: 'jaque', version: 1, games: bad }));
  assert.deepEqual([games.map(({ id }) => id), damaged, games[0]?.marks?.[0]?.best], [['e'], 5, undefined]);
});
