import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENDINGS } from '../src/endings/endings.ts';
import type { Request, Stockfish } from '../src/engine/stockfish.ts';
import { progressOf, trend } from '../src/games/progress.ts';
import { createGame } from '../src/games/record.ts';
import type { SavedGame } from '../src/games/record.ts';
import { EMPTY, addLines, answerLine, dueLines, learnedKey, lineKey, mergeStudy, passEnding, plusDays, readStudy, removeLine, toggleLearned } from '../src/games/study.ts';
import { Catalog } from '../src/openings/catalog.ts';
import catalogLines from '../src/openings/lines.ts';
import { SHEETS } from '../src/openings/sheets.ts';
import type { Mark, Verdict } from '../src/review/review.ts';
import { Game, parseSan, positionKey } from '../src/rules/index.ts';
import { EndingLesson } from '../src/ui/ending.ts';
import type { Table } from '../src/ui/lessons.ts';

const line = { moves: ['e4', 'e5'], color: 'w' } as const;
const key = lineKey(line);

test('acertar lleva a los 1, 3, 7 y 21 días, y fallar al primer plazo', () => {
  let study = addLines(EMPTY, [line, line], '2026-02-27');
  study = addLines(study, [line], '2026-03-05');
  assert.equal(study.lines.length, 1);
  assert.equal(dueLines(study, '2026-02-27').length, 1);
  const days = [true, true, true, true, true, false].map((right) => {
    const today = study.lines[0]!.due;
    study = answerLine(study, key, right, today);
    return [today, study.lines[0]!.due];
  });
  assert.deepEqual(days.map(([, due]) => due), ['2026-02-28', '2026-03-03', '2026-03-10', '2026-03-31', '2026-04-21', '2026-04-22']);
  assert.equal(dueLines(study, '2026-04-21').length, 0);
  assert.equal(removeLine(study, key).lines.length, 0);
  // El cambio de hora no se come un día.
  assert.equal(plusDays('2026-03-28', 2), '2026-03-30');
  assert.equal(plusDays('2026-10-24', 2), '2026-10-26');
});

test('lo estudiado se lee con cuidado y se junta sin perder lo más reciente', () => {
  const good = { ...line, step: 2, due: '2026-01-10', seen: '2026-01-07' };
  assert.deepEqual(readStudy({ lines: [good, { ...good, moves: ['e5'] }, { ...good, step: 9 }, { ...good, due: '<b>' }, null], endings: { dama: 9, '<b>': 3, torre: 'x' }, learned: ['family e4 c5', 'family e4 c5', 'otra e4', 'line <b>', 3] }), { lines: [good], endings: { dama: 9 }, learned: ['family e4 c5'], challenges: {}, course: { lessons: [], chapters: {} } });
  assert.deepEqual(readStudy(undefined), EMPTY);
  const newer = { ...good, step: 1, seen: '2026-01-08' };
  assert.equal(mergeStudy({ ...EMPTY, lines: [good] }, { ...EMPTY, lines: [newer] }).lines[0], newer);
  assert.equal(mergeStudy({ ...EMPTY, lines: [newer] }, { ...EMPTY, lines: [good] }).lines[0], newer);
  assert.deepEqual(passEnding(passEnding(EMPTY, 'dama', 9), 'dama', 12).endings, { dama: 9 });
});

test('lo aprendido se marca, se desmarca y se junta sin repetirse', () => {
  const [sicilian, najdorf] = [learnedKey('family', ['e4', 'c5']), learnedKey('variant', ['e4', 'c5', 'Nf3'])];
  const study = toggleLearned(toggleLearned(EMPTY, sicilian), najdorf);
  assert.deepEqual(toggleLearned(study, sicilian).learned, [najdorf]);
  assert.deepEqual(mergeStudy(study, toggleLearned(EMPTY, sicilian)).learned, [sicilian, najdorf]);
  // Todas las jugadas del catálogo sobreviven a guardarse y leerse.
  const all = new Catalog(catalogLines).openings.map(({ moves }) => learnedKey('line', moves));
  assert.equal(readStudy({ learned: all }).learned.length, new Set(all).size);
});

test('las líneas de las fichas son legales y no se repiten', () => {
  for (const { id, lines, pitfalls } of SHEETS) {
    const ends = [...lines, ...pitfalls].map(({ moves, name }) => {
      const sans = moves.split(' ');
      const game = Game.replay(sans);
      // Tal como las escribe el juego: el repaso compara los textos.
      assert.deepEqual(game.notation('en'), sans, `${id}: ${name}`);
      return positionKey(game.position);
    });
    assert.equal(new Set(ends).size, ends.length, id);
  }
});

const mark = (verdict: Verdict): Mark => ({ verdict, comment: '', chance: 50, loss: 0 });
const played = (id: string, more: Partial<SavedGame>): SavedGame => ({
  ...createGame({ mode: 'rival', color: 'w', level: 2, names: { w: 'Tú', b: 'Stockfish' } }), id, created: 1, moves: Array<string>(20).fill('x'), result: { winner: 'w', reason: 'checkmate' }, ...more,
});

test('el progreso cuenta resultados por nivel y solo los errores propios', () => {
  const marks = Array.from({ length: 20 }, (_, i) => mark(i % 2 ? 'blunder' : i === 4 ? 'mistake' : i === 6 ? 'inaccuracy' : 'good'));
  const { levels, games, unrated } = progressOf([
    played('b', { created: 2, marks, color: 'b' }), played('a', { marks }), played('sin valorar', { result: { winner: null, reason: 'agreement' } }),
    played('a medias', { result: null }), played('desde otra posición', { startFen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1' }), played('duo', { mode: 'duo', level: null }), played('corta', { moves: ['e4'], level: 5 }),
  ]);
  assert.deepEqual(levels, [{ level: 2, won: 1, drawn: 1, lost: 1 }, { level: 5, won: 1, drawn: 0, lost: 0 }]);
  assert.deepEqual(games.map(({ id, errors }) => [id, errors]), [['a', 1], ['b', 10]]);
  assert.equal(unrated, 1);
  const ten = Array.from({ length: 10 }, (_, i) => ({ id: '', created: i, level: 1 as const, errors: i < 5 ? 4 : 2 }));
  assert.deepEqual(trend(ten), { now: 2, before: 4 });
  assert.equal(trend(ten.slice(1)), null);
});

/** Un final sin pantalla: la máquina juega `replies` y se valora según `value`, visto por ella. */
function ending(id: string, replies: readonly string[], value: number): { lesson: EndingLesson; game: Game; passed: number[]; play: (san: string) => Promise<void> } {
  const lesson = new EndingLesson(ENDINGS.find((one) => one.id === id)!, 0, { onPassed: (moves) => passed.push(moves), onAgain: () => {}, onLeave: () => {} });
  const game = new Game(lesson.startFen);
  const passed: number[] = [];
  const queue = [...replies];
  const engine = { analyse: (_: Request) => Promise.resolve([{ score: { kind: 'centipawns', value }, moves: [queue[0] ?? 'a1a1'] }]) } as unknown as Stockfish;
  const table: Table = {
    engine, game, startFen: lesson.startFen, signal: new AbortController().signal, draw: () => {},
    play: async (move) => { queue.shift(); game.play(move); },
    back: (count) => { for (let i = 0; i < count; i++) game.undo(); },
  };
  void lesson.start(table);
  return { lesson, game, passed, play: async (san) => {
    game.play(parseSan(game.position, san));
    await lesson.moved();
  } };
}

test('los finales empiezan con el turno de quien practica', () => {
  for (const { starts, color, id } of ENDINGS) for (const fen of starts) {
    const { position, status } = new Game(fen);
    assert.equal(position.turn, color, id);
    assert.deepEqual(status, { kind: 'playing', check: false }, `${id}: ${fen}`);
  }
});

test('un final avisa si se escapa, deja deshacer y no cuenta con pistas', async () => {
  const lost = ending('dama', [], 0);
  await lost.play('Qd7');
  assert.match(lost.lesson.html, /ya no se puede ganar/);
  assert.equal(lost.lesson.ready, false);
  await lost.lesson.act('undo');
  assert.equal(lost.game.moves.length, 0);
  assert.equal(lost.lesson.ready, true);

  const going = ending('dama', ['e5e6'], -900);
  await going.play('Qd3');
  assert.equal(going.game.moves.length, 2);
  assert.equal(going.lesson.ready, true);
  await going.lesson.act('undo');
  assert.equal(going.game.moves.length, 0);
});

test('coronar cuenta cuando la máquina no puede comerse la figura', async () => {
  const { lesson, game, passed, play } = ending('peon', ['e7d7', 'd7c7', 'c7b7', 'b7a7', 'a7b7', 'b7a7', 'a7b7'], -900);
  for (const san of ['e4', 'Kf6', 'e5', 'e6', 'e7']) await play(san);
  assert.deepEqual(passed, []);
  await play('e8=Q');
  assert.equal(game.moves.length, 12);
  assert.match(lesson.html, /Conseguido/);
  assert.deepEqual(passed, [6]);
});
