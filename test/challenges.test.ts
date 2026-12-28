import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHALLENGES, PER_WORLD, WORLDS, currentOf, isOpen, worldOf } from '../src/challenges/challenges.ts';
import { EMPTY, mergeStudy, passChallenge, readStudy } from '../src/games/study.ts';
import { Game, legalMoves, parseUci, sameMove } from '../src/rules/index.ts';
import type { Move } from '../src/rules/index.ts';
import { ChallengeLesson } from '../src/ui/challenge.ts';
import type { Table } from '../src/ui/lessons.ts';

test('los 120 retos se pueden jugar y acaban como dice su mundo', () => {
  assert.equal(CHALLENGES.length, WORLDS.length * PER_WORLD);
  assert.equal(new Set(CHALLENGES.map(({ id }) => id)).size, CHALLENGES.length);
  const mates: Record<string, number> = { 'Da mate en una.': 1, 'Da mate en dos.': 2, 'Da mate en tres.': 3 };
  for (const [index, { id, fen, moves }] of CHALLENGES.entries()) {
    const game = new Game(fen);
    for (const uci of moves) game.play(parseUci(game.position, uci));
    const mate = mates[WORLDS[worldOf(index)]!.goal];
    assert.equal(game.status.kind === 'checkmate', mate !== undefined, id);
    if (mate) assert.equal(moves.length, mate * 2, id);
    // Siempre acaba quien resuelve.
    assert.equal(moves.length % 2, 0, id);
  }
});

test('cada reto abre el siguiente y se conserva la mejor nota', () => {
  const [first, second, third] = CHALLENGES.map(({ id }) => id);
  assert.deepEqual([0, 1].map((at) => isOpen({}, at)), [true, false]);
  const study = passChallenge(passChallenge(EMPTY, first!, 3), first!, 1);
  assert.equal(study.challenges[first!], 3);
  assert.equal(currentOf(study.challenges), 1);
  // Al juntar dos dispositivos puede quedar un hueco: lo superado sigue abierto.
  const merged = mergeStudy(study, passChallenge(passChallenge(EMPTY, first!, 2), third!, 2)).challenges;
  assert.deepEqual(merged, { [first!]: 3, [third!]: 2 });
  assert.deepEqual([1, 2, 3].map((at) => isOpen(merged, at)), [true, true, false]);
  assert.equal(currentOf(Object.fromEntries(CHALLENGES.map(({ id }) => [id, 1]))), CHALLENGES.length);
  assert.deepEqual(readStudy({ challenges: { [second!]: 2, [third!]: 9, '<b>': 1 } }).challenges, { [second!]: 2 });
});

/** Un reto puesto en un tablero sin pantalla. */
async function open(index: number): Promise<{ lesson: ChallengeLesson; game: Game; won: number[]; play: (uci: string) => Promise<void> }> {
  const won: number[] = [];
  const lesson = new ChallengeLesson(index, { onSolved: (stars) => won.push(stars), onNext: () => {}, onMap: () => {}, pause: 0 });
  const game = new Game(lesson.startFen);
  const table = {
    game, startFen: lesson.startFen, signal: new AbortController().signal, draw: () => {},
    play: async (move: Move) => { game.play(move); },
    back: (count: number) => { for (let i = 0; i < count; i++) game.undo(); },
  } as unknown as Table;
  await lesson.start(table);
  return { lesson, game, won, play: async (uci) => {
    const move = parseUci(game.position, uci);
    game.play(move);
    await lesson.moved(move);
  } };
}
const MATE_IN_TWO = 3 * PER_WORLD;

test('un reto sin fallos da tres estrellas, y cada fallo o pista quita una', async () => {
  const { moves } = CHALLENGES[MATE_IN_TWO]!;
  const clean = await open(MATE_IN_TWO);
  assert.equal(clean.game.position.turn, clean.lesson.color);
  await clean.play(moves[1]!);
  assert.deepEqual([clean.won, clean.game.moves.length, clean.lesson.ready], [[], 3, true]);
  await clean.play(moves[3]!);
  assert.deepEqual(clean.won, [3]);

  const { lesson, game, won, play } = await open(MATE_IN_TWO);
  const wrong = legalMoves(game.position).find((move) => !sameMove(move, parseUci(game.position, moves[1]!)))!;
  game.play(wrong);
  await lesson.moved(wrong);
  assert.deepEqual([game.moves.length, lesson.ready], [1, true]);
  await lesson.act('hint');
  await lesson.act('hint');
  await lesson.act('hint');
  await play(moves[1]!);
  await play(moves[3]!);
  assert.deepEqual(won, [1]);
  // Repetirlo empieza de cero.
  await lesson.act('again');
  await play(moves[1]!);
  await play(moves[3]!);
  assert.deepEqual(won, [1, 3]);
});

test('ver la solución no supera el reto', async () => {
  const { moves } = CHALLENGES[MATE_IN_TWO]!;
  const { lesson, game, won, play } = await open(MATE_IN_TWO);
  await lesson.act('solve');
  assert.deepEqual([won, game.moves.length], [[], moves.length]);
  await lesson.act('again');
  await play(moves[1]!);
  await play(moves[3]!);
  assert.deepEqual(won, [1]);
});
