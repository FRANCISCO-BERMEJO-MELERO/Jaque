import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHAPTERS, basePassed, examTasks, isUnlocked, lessonKey, matches, nextChapter, pawnRow, reviewTasks, skipTasks, wayOn } from '../src/course/course.ts';
import type { Learnt, Task } from '../src/course/course.ts';
import { EMPTY, answerChapter, dueChapters, finishLesson, mergeStudy, readStudy } from '../src/games/study.ts';
import { Game, parseUci } from '../src/rules/index.ts';
import type { Move } from '../src/rules/index.ts';
import { TaskLesson, runRound } from '../src/ui/course.ts';
import type { Lesson, Table } from '../src/ui/lessons.ts';

const learnt = (...ids: string[]): Learnt => ({ lessons: [], chapters: Object.fromEntries(ids.map((id) => [id, true])) });
const base = CHAPTERS.slice(0, 8).map(({ id }) => id);

test('las 64 casillas tienen capítulo y cada posición del curso se puede resolver', () => {
  assert.equal(CHAPTERS.length, 64);
  assert.equal(new Set(CHAPTERS.map(({ id }) => id)).size, 64);
  for (const { id, lessons, exam } of CHAPTERS.slice(8)) {
    assert.equal(exam.length, 18, id);
    for (const { name, tasks } of lessons) assert.ok(tasks.length >= 6, `${id}: ${name}`);
  }
  for (const { id, lessons, exam } of CHAPTERS) for (const { fen, steps } of [...exam, ...lessons.flatMap(({ tasks }) => tasks)]) {
    const game = new Game(fen);
    for (const at of steps.keys()) {
      const move = wayOn(game.position, steps.slice(at));
      assert.ok(move, `${id}: ${fen}`);
      game.play(move);
    }
    assert.equal(steps.length % 2, 1, `${id}: ${fen}`);
  }
});

test('tres exámenes seguidos de un capítulo no repiten ninguna posición', () => {
  for (const one of CHAPTERS.slice(8)) {
    const tries = [7, 8, 9].map((round) => examTasks(one, round));
    assert.deepEqual(tries.map(({ length }) => length), [6, 6, 6], one.id);
    assert.equal(new Set(tries.flat()).size, 18, one.id);
  }
  // Los de la primera fila son cortos y salen enteros.
  assert.deepEqual(examTasks(CHAPTERS[0]!, 5), CHAPTERS[0]!.exam);
});

test('ninguna posición sale dos veces en las columnas', () => {
  const fens = CHAPTERS.slice(8).flatMap(({ lessons, exam }) => [...exam, ...lessons.flatMap(({ tasks }) => tasks)]).map(({ fen }) => fen.split(' ').slice(0, 2).join(' '));
  assert.equal(new Set(fens).size, fens.length);
});

test('todos los capítulos y lecciones sobreviven a guardarse y leerse', () => {
  let study = EMPTY;
  for (const one of CHAPTERS) {
    one.lessons.forEach((_, i) => { study = finishLesson(study, lessonKey(one, i)); });
    study = answerChapter(study, one.id, true, '2026-12-28');
  }
  assert.deepEqual(readStudy(JSON.parse(JSON.stringify(study))), study);
});

test('las demostraciones son jugadas legales', () => {
  for (const { id, lessons } of CHAPTERS) for (const { name, demo } of lessons) {
    const game = new Game(demo.fen);
    for (const [, moves = ''] of demo.scenes) for (const step of moves.split(' ').filter(Boolean)) {
      const [move] = matches(game.position, step);
      assert.ok(move, `${id}, ${name}: ${step}`);
      game.play(move);
    }
  }
});

test('la primera fila abre las columnas y cada examen hace avanzar su peón', () => {
  const [tower, loose, fork] = ['torre', 'sueltas', 'doble'].map((id) => CHAPTERS.find((one) => one.id === id)!);
  assert.deepEqual([isUnlocked(learnt(), tower!), isUnlocked(learnt(), loose!)], [true, false]);
  assert.equal(basePassed(learnt(...base)), true);
  assert.deepEqual([loose!, fork!].map((one) => isUnlocked(learnt(...base), one)), [true, false]);
  assert.equal(nextChapter(learnt(...base)), CHAPTERS[8]);
  assert.deepEqual([pawnRow(learnt(...base), 1), pawnRow(learnt(...base, 'sueltas'), 1)], [1, 2]);
  assert.equal(pawnRow(learnt(...CHAPTERS.map(({ id }) => id)), 1), 8);
  assert.equal(nextChapter(learnt(...CHAPTERS.map(({ id }) => id))), undefined);
  assert.equal(new Set(skipTasks()).size, 8);
  assert.equal(new Set([...reviewTasks(loose!, 1), ...reviewTasks(loose!, 2)]).size, 6);
});

test('lo aprobado vuelve a salir, y fallar el repaso acorta el plazo', () => {
  let study = answerChapter(finishLesson(EMPTY, 'torre-1'), 'torre', true, '2026-12-28');
  assert.deepEqual(study.course, { lessons: ['torre-1'], chapters: { torre: { step: 1, due: '2026-12-29', seen: '2026-12-28' } } });
  assert.equal(answerChapter(study, 'torre', true, '2026-12-28'), study);
  assert.deepEqual([dueChapters(study, '2026-12-28'), dueChapters(study, '2026-12-29')], [[], ['torre']]);
  study = answerChapter(study, 'torre', true, '2026-12-29');
  assert.equal(study.course.chapters.torre!.due, '2027-01-01');
  assert.equal(answerChapter(study, 'torre', false, '2027-01-01').course.chapters.torre!.due, '2027-01-02');
  const other = answerChapter(finishLesson(EMPTY, 'peon-2'), 'torre', true, '2026-12-28');
  const merged = mergeStudy(other, study);
  assert.deepEqual([merged.course.lessons, merged.course.chapters], [['peon-2', 'torre-1'], study.course.chapters]);
  assert.deepEqual(readStudy(JSON.parse(JSON.stringify(merged))), merged);
  assert.deepEqual(readStudy({ course: { lessons: ['torre-1', '<b>', 3], chapters: { torre: { step: 9 }, '<b>': 1, peon: null } } }).course, { lessons: ['torre-1'], chapters: {} });
});

/** Un tablero sin pantalla. */
async function seat(lesson: Lesson): Promise<{ game: Game; play: (uci: string) => Promise<void> }> {
  const game = new Game(lesson.startFen);
  await lesson.start({
    game, startFen: lesson.startFen, signal: new AbortController().signal, draw: () => {},
    play: async (move: Move) => { game.play(move); },
    back: (count: number) => { for (let i = 0; i < count; i++) game.undo(); },
  } as unknown as Table);
  return { game, play: async (uci) => {
    const move = parseUci(game.position, uci);
    game.play(move);
    await lesson.moved(move);
  } };
}
const ORDER: Task = CHAPTERS[0]!.exam.at(-1)!;
const open = async (task: Task, exam: boolean) => {
  const done: boolean[] = [];
  const lesson = new TaskLesson(task, { title: '', help: false, exam, pause: 0, onDone: (clean) => done.push(clean), onNext: () => {}, onLeave: () => {} });
  return { lesson, done, ...await seat(lesson) };
};

test('una captura en mal orden obliga a empezar de nuevo y ya no cuenta como limpia', async () => {
  const { lesson, game, done, play } = await open(ORDER, false);
  await play('d4a4');
  assert.match(lesson.html, /Así ya no se puede/);
  assert.deepEqual([game.moves.length, lesson.ready, done], [0, true, []]);
  for (const uci of ['d4f4', 'f4a4', 'a4a6']) await play(uci);
  assert.deepEqual(done, [false]);
  const clean = await open(ORDER, false);
  for (const uci of ['d4f4', 'f4a4', 'a4a6']) await clean.play(uci);
  assert.deepEqual(clean.done, [true]);
});

test('en un examen solo hay un intento y se enseña la buena', async () => {
  const { lesson, done, play } = await open(ORDER, true);
  await play('d4d5');
  assert.deepEqual([done, lesson.ready, lesson.arrow], [[false], false, [27, 29]]);
});

test('en una lección, lo fallado sin ayuda vuelve hasta que sale limpio', async () => {
  const [one, two] = CHAPTERS[0]!.lessons[0]!.tasks;
  let [current, missed]: [Lesson | undefined, number] = [undefined, -1];
  const seen: string[] = [];
  runRound({ title: '', tasks: [one!, two!], helped: 1, exam: false, onLeave: () => {}, onEnd: (count) => { missed = count; }, teach: (lesson) => { current = lesson; seen.push(lesson.startFen); } });
  for (const hint of [false, true, false]) {
    const lesson = current!;
    const { play } = await seat(lesson);
    if (hint) await lesson.act('hint');
    await play(lesson.startFen === one!.fen ? 'd4d1' : 'g5b5');
    await lesson.act('next');
  }
  assert.deepEqual([seen, missed], [[one!.fen, two!.fen, two!.fen], 1]);
});
