import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, parseFen, parseSan, parseSquare, squareName } from '../src/rules/index.ts';
import { capturedBy, flipCell, materialLead, pieceOrigins, squareAt } from '../src/ui/layout.ts';

test('el tablero se lee igual desde los dos lados', () => {
  assert.equal(squareAt(5, 795, 800, 'w'), parseSquare('a1'));
  assert.equal(squareAt(5, 795, 800, 'b'), parseSquare('h8'));
  assert.equal(squareAt(450, 450, 800, 'w'), parseSquare('e4'));
  assert.equal(squareAt(450, 450, 800, 'b'), parseSquare('d5'));
  for (const [x, y] of [[-1, 5], [800, 5], [5, -1], [5, 800]] as const) {
    assert.equal(squareAt(x, y, 800, 'w'), null);
  }
  for (const bottom of ['w', 'b'] as const) {
    for (let square = 0; square < 64; square++) assert.equal(flipCell(flipCell(square, bottom), bottom), square);
  }
});

/** Movimientos que se animarían, como «e1>g1», al jugar y al deshacer. */
function animated(fen: string, san: string): { play: string[]; undo: string[] } {
  const game = new Game(fen);
  game.play(parseSan(game.position, san));
  const [before, after] = game.positions;
  const list = (origins: Map<number, number>): string[] =>
    [...origins].map(([to, from]) => `${squareName(from)}>${squareName(to)}`).sort();
  return { play: list(pieceOrigins(before!, after!)), undo: list(pieceOrigins(after!, before!)) };
}

test('cada figura sale de su casilla al jugar y vuelve al deshacer', () => {
  const cases = [
    ['4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'O-O', ['e1>g1', 'h1>f1'], ['f1>h1', 'g1>e1']],
    ['4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6', ['e5>d6'], ['d6>e5']],
    ['3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1', 'exd8=Q', ['e7>d8'], ['d8>e7']],
    ['4k3/8/8/3p4/8/2N5/8/4K1N1 w - - 0 1', 'Nxd5', ['c3>d5'], ['d5>c3']],
  ] as const;
  for (const [fen, san, play, undo] of cases) assert.deepEqual(animated(fen, san), { play, undo }, san);
});

test('las capturas cuentan la captura al paso y la pieza coronada', () => {
  const game = Game.replay('e4 Nf6 e5 d5 exd6 Nd5 dxc7 Nc6 cxd8=Q+ Nxd8'.split(' '));
  assert.deepEqual(capturedBy(game), { w: ['q', 'p', 'p'], b: ['q'] });
  assert.equal(materialLead(game.position, 'w'), 10);
  assert.equal(materialLead(parseFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), 'b'), -5);
});
