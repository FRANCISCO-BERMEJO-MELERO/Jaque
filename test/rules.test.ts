import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  Game, START_FEN, applyMove, formatFen, hasInsufficientMaterial, legalMoves, parseFen, parseSan, parseSquare,
  parseUci, toSan, toUci,
} from '../src/rules/index.ts';

function playAll(game: Game, sans: string): Game {
  for (const san of sans.split(' ')) game.play(parseSan(game.position, san));
  return game;
}

test('la FEN sobrevive a la ida y la vuelta', () => {
  for (const fen of [START_FEN, 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3', '8/8/4k3/8/8/4K3/4R3/8 b - - 12 60']) {
    assert.equal(formatFen(parseFen(fen)), fen);
  }
});

test('se rechazan las FEN imposibles', () => {
  for (const fen of [
    '',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1',
    'rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    '8/8/8/8/8/8/8/K7 w - - 0 1',
    'P3k3/8/8/8/8/8/8/4K3 w - - 0 1',
    '4k3/8/8/8/8/8/8/4K3 w K - 0 1',
    '4k3/8/8/8/8/8/8/4K3 w - e6 0 1',
    '4k3/4R3/8/8/8/8/8/4K3 w - - 0 1',
    '4k3/8/8/8/8/8/8/4K3 x - - 0 1',
  ]) {
    assert.throws(() => parseFen(fen), Error, fen);
  }
});

test('el mate del pastor termina la partida', () => {
  const game = playAll(new Game(), 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#');
  assert.deepEqual(game.status, { kind: 'checkmate', winner: 'w' });
  assert.deepEqual(game.notation('es'), ['e4', 'e5', 'Ac4', 'Cc6', 'Dh5', 'Cf6', 'Dxf7#']);
  assert.throws(() => game.play({ from: parseSquare('a7'), to: parseSquare('a6') }), /terminado/);
});

test('ahogado', () => {
  assert.deepEqual(new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status, { kind: 'draw', reason: 'stalemate' });
});

test('triple repetición, y deshacer la retira', () => {
  const game = playAll(new Game(), 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1');
  assert.equal(game.status.kind, 'playing');
  playAll(game, 'Ng8');
  assert.deepEqual(game.status, { kind: 'draw', reason: 'threefold-repetition' });
  game.undo();
  assert.equal(game.status.kind, 'playing');
});

test('la notación se corrige al deshacer y jugar otra cosa', () => {
  const game = playAll(new Game(), 'e4 e5 Nf3');
  assert.deepEqual(game.notation('es'), ['e4', 'e5', 'Cf3']);
  game.undo();
  game.undo();
  playAll(game, 'c5 Bc4 Nc6');
  assert.deepEqual(game.notation('es'), ['e4', 'c5', 'Ac4', 'Cc6']);
  assert.deepEqual(game.notation('en'), ['e4', 'c5', 'Bc4', 'Nc6']);
});

test('una captura al paso imposible no impide la repetición', () => {
  // Tras e4 ningún peón negro puede capturar, así que la posición cuenta desde el principio.
  const game = playAll(new Game(), 'e4 Nf6 Nf3 Ng8 Ng1 Nf6 Nf3 Ng8 Ng1');
  assert.deepEqual(game.status, { kind: 'draw', reason: 'threefold-repetition' });
});

test('regla de las 50 jugadas, con prioridad para el mate', () => {
  const game = new Game('7k/8/5K2/8/8/8/8/R7 w - - 99 80');
  playAll(game, 'Rb1');
  assert.deepEqual(game.status, { kind: 'draw', reason: 'fifty-moves' });
  const mate = playAll(new Game('7k/8/6K1/8/8/8/8/R7 w - - 99 80'), 'Ra8#');
  assert.equal(mate.status.kind, 'checkmate');
});

test('material insuficiente', () => {
  const cases: [string, boolean][] = [
    ['4k3/8/8/8/8/8/8/4K3 w - - 0 1', true],
    ['4k3/8/8/8/8/8/8/2B1K3 w - - 0 1', true],
    ['4k3/8/8/8/8/8/8/1N2K3 w - - 0 1', true],
    ['4kb2/8/8/8/8/8/8/2B1K3 w - - 0 1', true],
    ['2b1k3/8/8/8/8/8/8/2B1K3 w - - 0 1', false],
    ['4k3/8/8/8/8/8/8/1NN1K3 w - - 0 1', false],
    ['4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', false],
  ];
  for (const [fen, expected] of cases) assert.equal(hasInsufficientMaterial(parseFen(fen)), expected, fen);
});

test('no se puede enrocar en jaque, a través de un ataque ni sin derecho', () => {
  const castles = (fen: string): string[] => {
    const position = parseFen(fen);
    return legalMoves(position, parseSquare('e1')).map((move) => toSan(position, move)).filter((san) => san.startsWith('O'));
  };
  assert.deepEqual(castles('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1'), ['O-O', 'O-O-O']);
  assert.deepEqual(castles('4k3/8/8/8/8/4r3/8/R3K2R w KQ - 0 1'), []);
  assert.deepEqual(castles('4k3/8/8/8/8/5r2/8/R3K2R w KQ - 0 1'), ['O-O-O']);
  // Que ataquen b1 no impide el enroque largo.
  assert.deepEqual(castles('4k3/8/8/8/8/1r6/8/R3K2R w KQ - 0 1'), ['O-O', 'O-O-O']);
  assert.deepEqual(castles('4k3/8/8/8/8/8/8/R3K2R w - - 0 1'), []);
});

test('la notación distingue piezas iguales', () => {
  const san = (fen: string, uci: string): string => {
    const position = parseFen(fen);
    return toSan(position, parseUci(position, uci));
  };
  assert.equal(san('4k3/8/8/8/8/8/4K3/R6R w - - 0 1', 'a1d1'), 'Rad1');
  assert.equal(san('4k3/8/8/R7/8/8/4K3/R7 w - - 0 1', 'a1a3'), 'R1a3');
  assert.equal(san('6k1/8/8/8/Q6Q/8/K7/Q7 w - - 0 1', 'a4d4'), 'Qa4d4');
  // El caballo de e2 está clavado: no hay ambigüedad.
  assert.equal(san('4r1k1/8/8/8/8/8/4N3/1N2K3 w - - 0 1', 'b1c3'), 'Nc3');
});

test('coronación y captura al paso', () => {
  const promotion = parseFen('3r3k/4P3/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(legalMoves(promotion, parseSquare('e7')).length, 8);
  assert.equal(toUci(parseSan(promotion, 'exd8=Q+')), 'e7d8q');
  assert.equal(toSan(promotion, parseUci(promotion, 'e7d8q'), 'es'), 'exd8=D+');

  const position = parseFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');
  const after = applyMove(position, parseSan(position, 'exd6'));
  assert.equal(formatFen(after), '4k3/8/3P4/8/8/8/8/4K3 b - - 0 2');
});

test('se rechazan las jugadas ilegales, ambiguas o mal escritas', () => {
  const position = parseFen('4k3/8/8/8/8/8/4K3/R6R w - - 0 1');
  assert.throws(() => parseSan(position, 'Rd1'), /ambigua/);
  assert.throws(() => parseSan(position, 'Rb2'), /ilegal/);
  assert.throws(() => parseSan(position, 'hola'), /mal escrita/);
  assert.throws(() => new Game().play({ from: 12, to: 36 }), /ilegal/);
});
