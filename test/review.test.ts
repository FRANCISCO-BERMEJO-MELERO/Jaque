import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Line, Request, Stockfish } from '../src/engine/stockfish.ts';
import { addMark, createGame, updateGame } from '../src/games/record.ts';
import type { SavedGame } from '../src/games/record.ts';
import { drillsOf } from '../src/review/drills.ts';
import { whyBad, whyGood } from '../src/review/reasons.ts';
import { Reviewer, settle, verdictOf, worstMoves } from '../src/review/review.ts';
import type { Mark } from '../src/review/review.ts';
import { faultsOf, topicOf } from '../src/review/topics.ts';
import { chapterOf } from '../src/course/course.ts';
import { Game, START_FEN, applyMove, parseFen, parseUci } from '../src/rules/index.ts';
import type { Move, Position } from '../src/rules/index.ts';

const lineOf = (position: Position, ucis: string): Move[] => {
  let current = position;
  return ucis.split(' ').filter(Boolean).map((uci) => {
    const move = parseUci(current, uci);
    current = applyMove(current, move);
    return move;
  });
};
const bad = (fen: string, uci: string, best: string, reply: string): string | null => {
  const position = parseFen(fen);
  const move = parseUci(position, uci);
  return whyBad(position, move, lineOf(position, best), lineOf(applyMove(position, move), reply));
};
const good = (fen: string, uci: string, reply = ''): string | null => {
  const position = parseFen(fen);
  const move = parseUci(position, uci);
  return whyGood(position, move, lineOf(applyMove(position, move), reply));
};

test('cada motivo de una jugada mala se ve en el tablero', () => {
  // El mate del loco.
  assert.equal(bad('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g2g4', 'e2e4', 'd8h4'), 'Permite mate en 1 con Dh4#.');
  assert.equal(bad('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'g1f1', 'a1a8', 'g7g6'), 'Había mate en 1 con Ta8#.');
  assert.equal(bad('4k3/8/8/3r4/8/8/3N4/4K3 w - - 0 1', 'd2e4', 'd2f3', 'd5e5'), null);
  assert.equal(bad('4k3/8/8/r7/8/8/3N4/4K3 w - - 0 1', 'd2c4', 'd2f3', 'a5a1'), null);
  assert.equal(bad('4k3/8/8/r7/8/1N6/8/4K3 w - - 0 1', 'b3c5', 'b3d4', 'a5c5'), 'El caballo de c5 queda sin defensa: Txc5 lo captura.');
  assert.equal(bad('4k3/8/8/3r4/8/2N5/8/4K3 w - - 0 1', 'e1f1', 'c3d5', 'd5d2'), 'Se podía capturar la torre de d5, que no tenía defensa.');
  assert.equal(bad('4k3/8/8/8/1n6/8/P7/R3K3 w Q - 0 1', 'a2a4', 'e1d2', 'b4c2 e1d2 c2a1'), 'Permite un ataque doble: Cc2+ ataca al rey y a la torre de a1.');
  assert.equal(bad('4kb2/8/8/8/8/2N5/7P/4K3 w - - 0 1', 'h2h3', 'e1e2', 'f8b4 e1e2 b4c3'), 'El caballo de c3 queda clavado contra el rey, y después Axc3 lo captura.');
  assert.equal(bad('3qk3/8/5b2/8/8/8/3N4/3K3R w - - 0 1', 'h1h2', 'd1c2', 'f6c3 h2h8 c3h8'), null);
});

test('el material que se pierde o se deja de ganar unas jugadas después', () => {
  // De partidas entre niveles, con las líneas de Stockfish, revisadas a mano.
  const trapped = 'rnb1kb1r/1p3pp1/2pp1q1n/p3p2p/2N1P2P/8/PPPP1PPR/R1BQKBN1 w Qkq - 2 9';
  assert.equal(bad(trapped, 'g1e2', 'd1f3 b8d7 f3f6 g7f6 c4e3 f6f5 e3f5 h6f5', 'h6g4 f2f4 g4h2 c4b6 f6h4 g2g3 h4d8 b6a8'), 'Pierde una torre: Cg4, f4 y Cxh2.');
  assert.equal(bad('rnb1kb1r/1p3pp1/2pp1q1n/p3p2p/2N1P2P/8/PPPPNPPR/R1BQKB2 b Qkq - 3 9', 'c8d7', 'h6g4 g2g3 g4h2 f1g2 c8g4 d2d4 b8d7 d4d5', 'f2f3 d6d5 c4b6 a8a6 b6d7 b8d7'), 'Se escapa ganar una torre: Cg4, g3 y Cxh2.');
  // Un cambio igualado no pierde nada, y si con la buena se perdía igual, tampoco es culpa suya.
  assert.equal(bad('4k3/3p4/2n5/8/3N4/2P5/8/4K3 w - - 0 1', 'e1f1', 'e1e2 e8e7', 'c6d4 c3d4 e8e7 f1e2 e7d6 e2d3'), null);
  assert.equal(bad(trapped, 'g1e2', 'a2a3 h6g4 f2f4 g4h2 d2d4 f6h4', 'h6g4 f2f4 g4h2 c4b6 f6h4 g2g3'), null);
});

test('sin motivo demostrable se dice qué castiga la jugada', async () => {
  const { engine } = fakeEngine(({ moves }) => (moves.length ? cp(500, 'e7e5') : cp(100, 'd2d4')));
  assert.equal((await new Reviewer(engine, afterE4(), START_FEN, never).judge(0)).comment, 'Era mejor d4. La respuesta que la castiga es e5.');
});

test('cada motivo lleva a su capítulo del curso', () => {
  const cases: readonly (readonly [chapter: string, ...Parameters<typeof bad>])[] = [
    ['parar', 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g2g4', 'e2e4', 'd8h4'],
    ['mate-dama', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'g1f1', 'a1a8', 'g7g6'],
    ['sueltas', '4k3/8/8/r7/8/1N6/8/4K3 w - - 0 1', 'b3c5', 'b3d4', 'a5c5'],
    ['sueltas', '4k3/8/8/3r4/8/2N5/8/4K3 w - - 0 1', 'e1f1', 'c3d5', 'd5d2'],
    ['doble', '4k3/8/8/8/1n6/8/P7/R3K3 w Q - 0 1', 'a2a4', 'e1d2', 'b4c2 e1d2 c2a1'],
    ['clavada', '4kb2/8/8/8/8/2N5/7P/4K3 w - - 0 1', 'h2h3', 'e1e2', 'f8b4 e1e2 b4c3'],
  ];
  for (const [chapter, ...played] of cases) assert.equal(topicOf(bad(...played)!), chapter);
  for (const [text, chapter] of [['Había mate en 2 con Dh7+.', 'mate-sacrificio'], ['El rey queda expuesto: Dh4+ empieza una serie de jaques.', 'cuidar'], ['Txd5 ganaba material.', 'sueltas'], ['Era mejor Cf3.', undefined]] as const) assert.equal(topicOf(text), chapter);
  for (const id of ['parar', 'mate-dama', 'mate-sacrificio', 'doble', 'clavada', 'cuidar', 'sueltas']) assert.ok(chapterOf(id), id);
});

test('solo cuentan los errores propios, también si empiezan las negras', () => {
  const wrong = { verdict: 'blunder', comment: 'Permite mate en 1 con Dh4#.', chance: 0, loss: 60 } as Mark;
  const one = (color: 'w' | 'b', startFen: string, mode = 'rival') => ({ mode, color, startFen, marks: [wrong, null, { ...wrong, verdict: 'inaccuracy' }] }) as unknown as SavedGame;
  const black = START_FEN.replace(' w ', ' b ');
  assert.deepEqual([faultsOf([one('w', START_FEN), one('b', black)]), faultsOf([one('b', START_FEN), one('w', START_FEN, 'duo')])], [{ parar: 2 }, {}]);
});

test('una pieza defendida o ya perdida no se achaca a la jugada', () => {
  // La torre defendida por un peón: capturarla con la dama no gana nada.
  assert.equal(bad('3qk3/8/8/3R4/4P3/8/8/4K3 w - - 0 1', 'e1f1', 'e1e2', 'd8d5 e4d5'), null);
  // El caballo se perdía igual con la mejor jugada.
  assert.equal(bad('4k3/8/8/r1N5/8/8/7P/4K3 w - - 0 1', 'h2h3', 'h2h4', 'a5c5'), null);
});

test('los motivos de una jugada buena también se comprueban', () => {
  assert.equal(good('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1a8'), 'Jaque mate.');
  assert.equal(good('4k3/8/8/3r4/8/2N5/8/4K3 w - - 0 1', 'c3d5'), 'Captura la torre de d5, que no tenía defensa.');
  assert.equal(good('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7', 'e8d7 c7a8'), 'Ataque doble al rey y a la torre de a8.');
  assert.equal(good(START_FEN, 'e2e4', 'e7e5'), null);
  assert.equal(good('4k3/8/8/r2N4/8/8/8/4K3 w - - 0 1', 'd5e3'), 'Salva el material que estaba amenazado.');
  assert.equal(good('4k3/8/8/r2N4/8/8/8/4K3 w - - 0 1', 'd5f6', 'e8f7'), null);
});

/** Un motor que contesta según cuántas jugadas lleve la posición y el tiempo que se le dé. */
const fakeEngine = (answer: (request: Request) => Line): { engine: Stockfish; asked: Request[] } => {
  const asked: Request[] = [];
  const engine = { analyse: (request: Request) => { asked.push(request); return Promise.resolve([answer(request)]); } };
  return { engine: engine as unknown as Stockfish, asked };
};
const cp = (value: number, ...moves: string[]): Line => ({ score: { kind: 'centipawns', value }, moves });
const slow = ({ limit }: Request): boolean => 'milliseconds' in limit && limit.milliseconds > 1000;
const afterE4 = (): Game => Game.replay(['e4']);
const never = new AbortController().signal;

test('un error grave solo se señala si los dos análisis coinciden', async () => {
  const sure = fakeEngine(({ moves }) => (moves.length ? cp(500, 'e7e5') : cp(100, 'd2d4')));
  const blunder = await new Reviewer(sure.engine, afterE4(), START_FEN, never).judge(0);
  assert.equal(blunder.verdict, 'blunder');
  assert.equal(blunder.best, 'd2d4');
  assert.equal(sure.asked.length, 4);

  const unsure = fakeEngine((request) => (request.moves.length ? cp(slow(request) ? 0 : 500, 'e7e5') : cp(100, 'd2d4')));
  const doubt = await new Reviewer(unsure.engine, afterE4(), START_FEN, never).judge(0);
  assert.equal(doubt.verdict, 'doubtful');
  assert.equal(doubt.best, undefined);
});

test('la mejor jugada es excelente aunque el motor cambie de opinión al verla', async () => {
  const { engine } = fakeEngine(({ moves }) => (moves.length ? cp(300, 'e7e5') : cp(100, 'e2e4')));
  assert.equal((await new Reviewer(engine, afterE4(), START_FEN, never).judge(0)).verdict, 'excellent');
});

test('el mate se valora sin preguntar por la posición final, y cada posición una sola vez', async () => {
  const mate = Game.replay(['f3', 'e5', 'g4', 'Qh4#']);
  const { engine, asked } = fakeEngine(({ moves }) => ({ score: { kind: 'mate', value: moves.length === 3 ? 1 : -1 }, moves: moves.length === 3 ? ['d8h4'] : [] }));
  const reviewer = new Reviewer(engine, mate, START_FEN, never);
  const last = await reviewer.judge(3);
  assert.deepEqual([last.verdict, last.comment, last.chance], ['excellent', 'Jaque mate.', 0]);
  await reviewer.judge(3);
  assert.equal(asked.length, 1);
});

test('permitir un mate corto es un error aunque la partida ya estuviera perdida', async () => {
  const game = Game.replay('f3 e5 g4'.split(' '));
  const { engine } = fakeEngine(({ moves }) => (moves.length === 3
    ? { score: { kind: 'mate', value: 1 }, moves: ['d8h4'] } : cp(-1200, 'e2e4')));
  const mark = await new Reviewer(engine, game, START_FEN, never).judge(2);
  assert.deepEqual([mark.verdict, mark.comment], ['mistake', 'Permite mate en 1 con Dh4#. Era mejor e4.']);
});

test('con la partida decidida no hay «excelente», salvo la mejor jugada o un mate', async () => {
  const lost = (loss: number, best = 'd2d4') => fakeEngine(({ moves }) => (moves.length ? cp(900 + loss, 'e7e5') : cp(-900, best))).engine;
  const judge = async (engine: Stockfish) => (await new Reviewer(engine, afterE4(), START_FEN, never).judge(0)).verdict;
  assert.deepEqual([await judge(lost(20)), await judge(lost(1200)), await judge(lost(20, 'e2e4'))], ['neutral', 'neutral', 'excellent']);
  // Pasar de igualado a perdido sigue siendo un error grave, y de ganado a igualado también.
  assert.equal(await judge(fakeEngine(({ moves }) => (moves.length ? cp(900, 'e7e5') : cp(0, 'd2d4'))).engine), 'blunder');
  assert.equal(await judge(fakeEngine(({ moves }) => (moves.length ? cp(0, 'e7e5') : cp(900, 'd2d4'))).engine), 'blunder');

  const mark: Mark = { verdict: 'excellent', comment: 'Tan buena como d4.', chance: 95, loss: 1, best: 'd2d4' };
  assert.deepEqual([settle(mark, 'w').verdict, settle(mark, 'b').verdict, settle({ ...mark, chance: 50 }, 'w').verdict], ['neutral', 'neutral', 'excellent']);
  assert.equal(settle({ ...mark, comment: 'Jaque mate.' }, 'w').verdict, 'excellent');
  assert.equal(settle({ ...mark, chance: 50, comment: 'Era la única jugada legal.' }, 'w').verdict, 'neutral');
  // Volver a pasarla no la cambia: se hace cada vez que se lee.
  assert.deepEqual(settle(settle(mark, 'w'), 'w'), settle(mark, 'w'));
});

test('las categorías y los errores que más costaron', () => {
  assert.deepEqual([0, 3, 8, 15, 40].map(verdictOf), ['excellent', 'good', 'inaccuracy', 'mistake', 'blunder']);
  const mark = (loss: number): Mark => ({ verdict: verdictOf(loss), comment: '', chance: 50, loss });
  const marks = [mark(15), mark(50), mark(30), null, mark(25), mark(8), mark(40)];
  const turnOf = (ply: number) => (ply % 2 ? 'b' : 'w');
  assert.deepEqual(worstMoves(marks, turnOf, 'w'), [2, 4, 6]);
  assert.deepEqual(worstMoves(marks, turnOf, null), [1, 2, 6]);
});

test('deshacer retira también la valoración', () => {
  const game = Game.replay(['e4', 'e5']);
  let saved = updateGame(createGame({ mode: 'rival', color: 'w', level: 1, names: { w: 'a', b: 'b' } }), game);
  const mark: Mark = { verdict: 'good', comment: '', chance: 50, loss: 3 };
  saved = addMark(saved, 0, mark);
  assert.deepEqual(saved.marks, [mark, null]);
  game.undo();
  assert.deepEqual(updateGame(saved, game).marks, [mark]);
});

test('los ejercicios salen de los fallos propios, sin repetir y con los pendientes delante', () => {
  const fault = (best: string): Mark => ({ verdict: 'blunder', comment: '', chance: 50, loss: 30, best });
  const played = (id: string, sans: string, marks: (Mark | null)[], more: object = {}): SavedGame => ({
    ...createGame({ mode: 'rival', color: 'w', level: 1, names: { w: 'a', b: 'b' } }), id, moves: sans.split(' '), marks, ...more,
  });
  const drills = drillsOf([
    played('resuelta', 'f3 e5', [fault('e2e4'), null], { solved: [0] }),
    played('rival', 'e4 a5', [null, fault('e7e5')]),
    played('doble', 'e4 e5 Ke2', [null, null, fault('g1f3')]),
    played('repetida', 'e4 e5 Qg4', [null, null, fault('g1f3')]),
    played('entre dos', 'e4 e5 a3', [null, null, fault('g1f3')], { mode: 'duo' }),
    played('rota', 'e4 Zz9', [fault('d2d4'), null]),
  ]);
  assert.deepEqual(drills.map(({ id, ply, solved }) => [id, ply, solved]), [['doble', 2, false], ['resuelta', 0, true]]);
});

test('en un ejercicio el comentario no desvela la jugada buena', async () => {
  const { engine } = fakeEngine(({ moves }) => (moves.length ? cp(500, 'e7e5') : cp(100, 'd2d4')));
  const mark = await new Reviewer(engine, afterE4(), START_FEN, never).judge(0, { secret: true });
  assert.equal(mark.comment, 'Había algo mejor.');
});
