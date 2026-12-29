import { BASE, CHAPTERS, COLUMNS, SLIPS, basePassed, examTasks, isPassed, isUnlocked, lessonKey, matches, pawnRow, wayOn } from '../course/course.ts';
import type { Chapter, Demo, Learnt, Task } from '../course/course.ts';
import { parseFen, parseSquare, sameMove } from '../rules/index.ts';
import type { Color, Move, Square } from '../rules/index.ts';
import type { Lesson, Table } from './lessons.ts';
import { figureHtml, shadeHtml } from './pieces.ts';

/** Lo que se espera para que se vea una jugada. Las pruebas lo quitan. */
const PAUSE = 450;
/** Lo que se tarda en leer una frase antes de que se mueva nada. */
const reading = (text: string): number => 700 + text.length * 22;
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

interface DemoOptions {
  readonly title: string;
  readonly onDone: () => void;
  readonly onLeave: () => void;
}

/** El tablero explica una idea, escena a escena. Aquí no se mueve nada a mano. */
export class DemoLesson implements Lesson {
  /** Las explicaciones se ven siempre desde las blancas. */
  readonly color: Color = 'w';
  readonly startFen: string;
  readonly title: string;
  readonly ready = false;
  html: string;
  buttons: Record<string, string> = {};
  arrow: Square[] = [];
  readonly #demo: Demo;
  readonly #options: DemoOptions;
  #table!: Table;
  #scene = 0;

  constructor(demo: Demo, options: DemoOptions) {
    this.#demo = demo;
    this.#options = options;
    this.startFen = demo.fen;
    this.title = options.title;
    this.html = `<p>${demo.scenes[0]![0]}</p>`;
  }

  async start(table: Table): Promise<void> {
    this.#table = table;
    await this.#show();
  }

  async moved(): Promise<void> {}

  async #show(): Promise<void> {
    const { game, signal, draw, play } = this.#table;
    const [say, moves = '', marks = ''] = this.#demo.scenes[this.#scene]!;
    this.html = `<p>${say}</p>`;
    this.arrow = marks.split(' ').filter(Boolean).map(parseSquare);
    this.buttons = {};
    const steps = moves.split(' ').filter(Boolean);
    if (steps.length > 0) {
      draw();
      await wait(reading(say));
      for (const step of steps) {
        if (signal.aborted) return;
        await play(matches(game.position, step)[0]!);
        await wait(PAUSE);
      }
      if (signal.aborted) return;
      this.arrow = [];
    }
    const last = this.#scene === this.#demo.scenes.length - 1;
    this.buttons = { ...(last ? { done: 'Ahora tú', again: 'Otra vez' } : { next: 'Sigue' }), leave: 'Curso' };
    draw();
  }

  async act(name: string): Promise<void> {
    if (name === 'leave') return this.#options.onLeave();
    if (name === 'done') return this.#options.onDone();
    if (name === 'again') {
      this.#table.back(this.#table.game.moves.length);
      this.#scene = 0;
    } else this.#scene++;
    await this.#show();
  }
}

interface TaskOptions {
  readonly title: string;
  /** Señala desde el principio qué figura hay que mover. */
  readonly help: boolean;
  /** Un solo intento y sin pistas. */
  readonly exam: boolean;
  /** Se llama una vez, al resolverla o, en un examen, al fallarla. `clean`: a la primera y sin pistas. */
  readonly onDone: (clean: boolean) => void;
  readonly onNext: () => void;
  readonly onLeave: () => void;
  readonly pause?: number;
}

/** Una posición del curso. */
export class TaskLesson implements Lesson {
  readonly color: Color;
  readonly startFen: string;
  readonly title: string;
  html: string;
  buttons: Record<string, string> = {};
  ready = false;
  arrow: Square[] = [];
  readonly #task: Task;
  readonly #options: TaskOptions;
  #table!: Table;
  #faults = 0;
  #hinted = false;

  constructor(task: Task, options: TaskOptions) {
    this.#task = task;
    this.#options = options;
    this.startFen = task.fen;
    this.color = parseFen(task.fen).turn;
    this.title = options.title;
    this.html = `<p>${task.say}</p>`;
  }

  async start(table: Table): Promise<void> {
    this.#table = table;
    this.#turn();
  }

  #way(): Move {
    const { game } = this.#table;
    return wayOn(game.position, this.#task.steps.slice(game.moves.length))!;
  }

  #turn(note = ''): void {
    const { exam, help } = this.#options;
    this.ready = true;
    // Con ayuda, o tras fallar dos veces la misma posición, se señala la figura.
    this.arrow = !exam && (help || this.#faults > 1) ? [this.#way().from] : [];
    this.html = `${note}<p>${this.#task.say}</p>`;
    this.buttons = exam ? { leave: 'Dejarlo' } : { hint: 'Pista', leave: 'Curso' };
    this.#table.draw();
  }

  async moved(move: Move): Promise<void> {
    const { game, signal, back, draw, play } = this.#table;
    const { steps } = this.#task;
    const pause = this.#options.pause ?? PAUSE;
    const ply = game.moves.length - 1;
    const mate = game.status.kind === 'checkmate';
    const fits = mate || matches(game.positions[ply]!, steps[ply]!).some((one) => sameMove(one, move));
    const last = mate || ply === steps.length - 1;
    this.ready = false;
    this.arrow = [];
    this.buttons = {};
    if (!fits || (!last && !wayOn(game.position, steps.slice(ply + 1)))) {
      this.#faults++;
      // Una jugada que vale por sí sola pero cierra el camino obliga a empezar de nuevo.
      const title = fits ? 'Así ya no se puede' : 'No es esa';
      this.html = `<h3 class="mistake">${title}</h3>`;
      draw();
      await wait(pause * 2);
      if (signal.aborted) return;
      back(fits ? game.moves.length : 1);
      if (!this.#options.exam) return this.#turn(this.html);
      const { from, to } = this.#way();
      this.arrow = [from, to];
      this.html += '<p>Era esta.</p>';
      return this.#finish(false);
    }
    if (last) {
      this.html = '<h3 class="excellent">Bien</h3>';
      return this.#finish(this.#faults === 0 && !this.#hinted);
    }
    this.html = `<p>${this.#task.say}</p>`;
    draw();
    await wait(pause);
    if (signal.aborted) return;
    await play(this.#way());
    if (!signal.aborted) this.#turn();
  }

  #finish(clean: boolean): void {
    this.#options.onDone(clean);
    this.buttons = { next: 'Siguiente', leave: this.#options.exam ? 'Dejarlo' : 'Curso' };
    this.#table.draw();
  }

  async act(name: string): Promise<void> {
    if (name === 'leave') return this.#options.onLeave();
    if (name === 'next') return this.#options.onNext();
    this.#hinted = true;
    const { from, to } = this.#way();
    this.arrow = this.arrow.length === 0 ? [from] : [from, to];
    this.#table.draw();
  }
}

export interface Round {
  readonly title: string;
  readonly demo?: Demo;
  readonly tasks: readonly Task[];
  /** Cuántas de las primeras llevan ayuda. */
  readonly helped: number;
  readonly exam: boolean;
  /** Al terminar, con las posiciones que no salieron a la primera. */
  readonly onEnd: (missed: number) => void;
  readonly onLeave: () => void;
  readonly teach: (lesson: Lesson) => void;
}

/** Pasa una tanda de posiciones. En una lección, la que se falla sin ayuda vuelve al final hasta que sale limpia. */
export function runRound({ title, demo, tasks, helped, exam, onEnd, onLeave, teach }: Round): void {
  const queue = tasks.map((task, i) => ({ task, help: i < helped }));
  let missed = 0;
  const next = (): void => {
    const one = queue.shift();
    if (!one) return onEnd(missed);
    teach(new TaskLesson(one.task, {
      title: `${title}. ${queue.length === 0 ? 'La última' : `Quedan ${queue.length + 1}`}`, help: one.help, exam, onLeave, onNext: next,
      onDone: (clean) => {
        if (clean || one.help) return;
        missed++;
        if (!exam) queue.push(one);
      },
    }));
  };
  if (demo) teach(new DemoLesson(demo, { title, onDone: next, onLeave }));
  else next();
}

const placeOf = ({ column, row }: Chapter): string => (row === 0 ? 'Lo básico' : `${COLUMNS[column]}, fila ${row + 1}`);

/** Lo que se cuenta de la casilla elegida. `faults`: errores de ese tema en las partidas propias. */
export function panelHtml(learnt: Learnt, one: Chapter, due: number, faults: number): string {
  const [open, passed, base] = [isUnlocked(learnt, one), isPassed(learnt, one), basePassed(learnt)];
  const done = one.lessons.map((_, i) => learnt.lessons.includes(lessonKey(one, i)));
  const next = done.indexOf(false);
  const rows = one.lessons.map(({ name }, i) =>
    `<button type="button" class="row" data-lesson="${i}" ${open ? '' : 'disabled'}><b>${name}</b>${done[i] ? '<small>Hecha</small>' : ''}</button>`).join('')
    + `<button type="button" class="row" data-lesson="exam" ${open ? '' : 'disabled'}><b>Examen</b><small>${passed ? 'Aprobado' : `${examTasks(one, 0).length} posiciones`}</small></button>`;
  const why = open ? '' : !base ? 'Se abre al aprobar toda la primera fila.' : `Se abre al aprobar «${CHAPTERS[(one.row - 1) * 8 + one.column]!.name}».`;
  const start = open && !passed
    ? `<button type="button" class="primary" data-lesson="${next < 0 ? 'exam' : next}">${next < 0 ? 'Hacer el examen' : next === 0 ? 'Empezar' : 'Seguir'}</button>` : '';
  const own = faults > 0 ? `<p>En tus partidas: ${faults} ${faults === 1 ? 'error' : 'errores'} de este tema.</p>` : '';
  const extra = [
    due > 0 ? `<button type="button" class="link" data-go="revise">Repasar lo de hoy (${due})</button>` : '',
    base ? '' : '<button type="button" class="link" data-go="skip">Ya sé mover: hacer la prueba</button>',
  ].join('');
  return `<p class="where">${placeOf(one)}</p><h3>${one.name}</h3>${why ? `<p>${why}</p>` : ''}${own}${start}<div class="list">${rows}</div>${extra ? `<div class="extra">${extra}</div>` : ''}`;
}

/** El tablero de 64 capítulos. Cada columna tiene un peón, que está en el primero sin aprobar. */
export function atlasHtml(learnt: Learnt, selected: number): string {
  const squares = Array.from({ length: 64 }, (_, i) => {
    const at = (7 - Math.floor(i / 8)) * 8 + i % 8;
    const one = CHAPTERS[at]!;
    const passed = isPassed(learnt, one);
    const parts = one.lessons.length + 1;
    const done = passed ? parts : one.lessons.filter((_, n) => learnt.lessons.includes(lessonKey(one, n))).length;
    const pawn = pawnRow(learnt, one.column);
    const sign = one.row === 0 ? BASE[one.column]!.sign : '';
    const drawing = sign === '' ? (Math.min(pawn, 7) === one.row ? `<span class="pawn">${figureHtml(pawn === 8 ? 'q' : 'p', 'w')}</span>` : '')
      : sign === '#' || sign === '0-0' ? `<b>${sign}</b>` : shadeHtml(sign);
    const state = passed ? 'aprobado' : !isUnlocked(learnt, one) ? 'cerrado' : `${done} de ${one.lessons.length} lecciones`;
    return `<button type="button" class="${isUnlocked(learnt, one) ? '' : 'shut'}" data-square="${at}" style="--done:${Math.round(done / parts * 100)}%" tabindex="${at === selected ? 0 : -1}" ${at === selected ? 'aria-current="true"' : ''} aria-label="${one.name}. ${placeOf(one)}, ${state}">${drawing}</button>`;
  }).join('');
  return `<div class="squares" role="group" aria-label="Los 64 capítulos">${squares}</div><div class="files" aria-hidden="true">${COLUMNS.map((name) => `<span>${name}</span>`).join('')}</div>`;
}

export const examPassed = (missed: number): boolean => missed <= SLIPS;
