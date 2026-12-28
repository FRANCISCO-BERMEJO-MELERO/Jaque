import type { Stockfish } from '../engine/stockfish.ts';
import type { Drill } from '../review/drills.ts';
import { Reviewer } from '../review/review.ts';
import type { Mark } from '../review/review.ts';
import { parseUci } from '../rules/index.ts';
import type { Color, Game, Move, Square } from '../rules/index.ts';

/** El tablero que main.ts presta a una lección. */
export interface Table {
  readonly engine: Stockfish;
  readonly game: Game;
  readonly startFen: string;
  /** Se cancela al salir de la lección. */
  readonly signal: AbortSignal;
  /** Mueve una figura en el tablero. */
  play(move: Move): Promise<void>;
  /** Retira las últimas jugadas. */
  back(count: number): void;
  /** Vuelve a pintar la lección. */
  draw(): void;
}

/** Algo que se practica en el tablero: main.ts enseña su estado y le pasa las jugadas y los botones. */
export interface Lesson {
  readonly color: Color;
  readonly startFen: string;
  readonly title: string;
  readonly html: string;
  readonly buttons: Readonly<Record<string, string>>;
  /** Si se puede mover. */
  readonly ready: boolean;
  /** Casillas que se señalan: la figura y, si se da, el destino. */
  readonly arrow: readonly Square[];
  start(table: Table): Promise<void>;
  moved(move: Move): Promise<void>;
  act(name: string): Promise<void>;
}

export interface DrillOptions {
  /** «4. Cxe5», la jugada que se hizo en la partida. */
  readonly failed: string;
  readonly left: number;
  readonly sayMark: (mark: Mark) => string;
  readonly onSolved: () => void;
  readonly onNext: () => void;
}

/** Encontrar una jugada buena donde se falló. Vale cualquiera que lo sea, no solo la mejor. */
export class DrillLesson implements Lesson {
  readonly color: Color;
  readonly startFen: string;
  readonly title: string;
  html: string;
  buttons: Record<string, string> = { hint: 'Pista', solve: 'Ver la solución' };
  ready = true;
  arrow: Square[] = [];
  readonly #drill: Drill;
  readonly #options: DrillOptions;
  #table!: Table;

  constructor(drill: Drill, options: DrillOptions) {
    this.#drill = drill;
    this.#options = options;
    this.color = drill.color;
    this.startFen = drill.fen;
    this.title = options.left > 1 ? `Ejercicio. Quedan ${options.left}` : 'Último ejercicio';
    this.html = `<p>En tu partida jugaste <b>${options.failed}</b>. Busca algo mejor.</p>`;
  }

  async start(table: Table): Promise<void> {
    this.#table = table;
  }

  async moved(move: Move): Promise<void> {
    const { engine, game, startFen, signal } = this.#table;
    this.ready = false;
    this.arrow = [];
    this.buttons = {};
    this.html = '<p>Comprobando la jugada…</p>';
    this.#table.draw();
    let mark: Mark;
    try {
      mark = await new Reviewer(engine, game, startFen, signal).judge(0, { secret: true });
    } catch (error) {
      if (signal.aborted) return;
      this.html = '<p>No se ha podido comprobar la jugada.</p>';
      this.buttons = { again: 'Probar otra' };
      this.#table.draw();
      throw error;
    }
    if (signal.aborted) return;
    const best = parseUci(game.positions[0]!, this.#drill.best);
    const right = mark.verdict === 'excellent' || mark.verdict === 'good' || (best.from === move.from && best.to === move.to && best.promotion === move.promotion);
    this.html = (right ? '<h3 class="excellent">Bien visto</h3>' : '') + this.#options.sayMark(mark);
    this.buttons = right ? { next: this.#options.left > 1 ? 'Siguiente' : 'Terminar' } : { again: 'Probar otra', solve: 'Ver la solución' };
    if (right) this.#options.onSolved();
    this.#table.draw();
  }

  async act(name: string): Promise<void> {
    const { game, signal } = this.#table;
    if (name === 'next') return this.#options.onNext();
    const best = parseUci(game.positions[0]!, this.#drill.best);
    if (name === 'hint') this.arrow = [best.from];
    if (game.moves.length > 0) this.#table.back(game.moves.length);
    if (name === 'again') {
      this.ready = true;
      this.html = `<p>Busca algo mejor que <b>${this.#options.failed}</b>.</p>`;
      this.buttons = { hint: 'Pista', solve: 'Ver la solución' };
    }
    if (name === 'solve') {
      this.ready = false;
      this.arrow = [];
      this.buttons = {};
      await this.#table.play(best);
      if (signal.aborted) return;
      this.html = `<p>La mejor era <b>${game.notation('es')[0]}</b>. Este ejercicio volverá a salir.</p>`;
      this.buttons = { again: 'Hacerlo yo', next: this.#options.left > 1 ? 'Siguiente' : 'Terminar' };
    }
    this.#table.draw();
  }
}
