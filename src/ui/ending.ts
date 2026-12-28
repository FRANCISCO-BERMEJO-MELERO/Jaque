import type { Ending } from '../endings/endings.ts';
import { hint } from '../engine/rival.ts';
import type { Line } from '../engine/stockfish.ts';
import { winChance } from '../review/review.ts';
import { parseUci, toUci } from '../rules/index.ts';
import type { Color, Move, Square } from '../rules/index.ts';
import type { Lesson, Table } from './lessons.ts';

export interface EndingOptions {
  /** `moves` son las jugadas propias. No se llama si se ha pedido una pista. */
  readonly onPassed: (moves: number) => void;
  readonly onAgain: () => void;
  readonly onLeave: () => void;
}

const QUICK = 400;
/** Aguantar más no enseña nada nuevo. */
const ENOUGH = 15;
const GOALS: Readonly<Record<Ending['goal'], string>> = { mate: 'Da mate.', crown: 'Corona el peón sin perderlo.', draw: `Consigue tablas o aguanta ${ENOUGH} jugadas.` };

/** Si la valoración, vista por la máquina, dice que el objetivo se ha perdido. */
export const isLost = (goal: Ending['goal'], chance: number): boolean => (goal === 'draw' ? chance > 75 : chance > 30);

/** Un final contra la mejor defensa. Avisa en cuanto se escapa el resultado. */
export class EndingLesson implements Lesson {
  readonly color: Color;
  readonly startFen: string;
  readonly title: string;
  html = '';
  buttons: Record<string, string> = {};
  ready = false;
  arrow: Square[] = [];
  readonly #ending: Ending;
  readonly #options: EndingOptions;
  #table!: Table;
  #clue: Move | null = null;
  #helped = false;

  constructor(ending: Ending, start: number, options: EndingOptions) {
    this.#ending = ending;
    this.#options = options;
    this.color = ending.color;
    this.title = ending.title;
    this.startFen = ending.starts[start % ending.starts.length]!;
  }

  async start(table: Table): Promise<void> {
    this.#table = table;
    this.#turn();
  }

  #turn(): void {
    const { game, draw } = this.#table;
    this.ready = true;
    this.arrow = [];
    this.#clue = null;
    this.html = game.moves.length === 0 ? `<p><b>${GOALS[this.#ending.goal]}</b> ${this.#ending.how}</p>` : `<p>${GOALS[this.#ending.goal]} Llevas ${game.moves.length / 2}.</p>`;
    this.buttons = { hint: 'Pista', ...(game.moves.length > 0 && { undo: 'Deshacer', restart: 'Desde el principio' }) };
    draw();
  }

  #stop(html: string, buttons: Record<string, string>): void {
    this.ready = false;
    this.html = html;
    this.buttons = buttons;
    this.#table.draw();
  }

  #failed(why: string): void {
    this.#stop(`<h3 class="mistake">Se te ha escapado</h3><p>${why}</p>`, { undo: 'Deshacer', restart: 'Desde el principio' });
  }

  /** Mira si se ha acabado. `replied` dice si la máquina ya ha contestado. */
  #ended(replied: boolean): boolean {
    const { game } = this.#table;
    const { goal } = this.#ending;
    const { status, position } = game;
    const count = Math.ceil(game.moves.length / 2);
    const crowned = goal === 'crown' && replied && position.board.some((piece) => piece?.color === this.color && (piece.type === 'q' || piece.type === 'r'));
    const passed = goal === 'draw' ? status.kind === 'draw' || (replied && status.kind === 'playing' && count >= ENOUGH) : (status.kind === 'checkmate' && status.winner === this.color) || (crowned && status.kind === 'playing');
    if (passed) {
      if (!this.#helped) this.#options.onPassed(count);
      this.#stop(`<h3 class="excellent">Conseguido</h3><p>En ${count} ${count === 1 ? 'jugada' : 'jugadas'}${this.#helped ? ', con pistas. Prueba ahora sin ellas.' : '.'}</p>`, { again: 'Otra posición', leave: 'Finales' });
      return true;
    }
    if (status.kind === 'playing') return false;
    this.#failed(status.kind === 'checkmate' ? 'Te han dado mate.' : status.reason === 'stalemate' ? 'El rey no tiene jugadas y no está en jaque: es ahogado, tablas.'
      : status.reason === 'insufficient-material' ? 'Ya no queda material para dar mate.' : status.reason === 'threefold-repetition' ? 'La posición se ha repetido tres veces: tablas.' : 'Han pasado 50 jugadas sin capturas ni avances de peón: tablas.');
    return true;
  }

  async #look(milliseconds: number): Promise<Line> {
    const { engine, game, startFen, signal } = this.#table;
    const [line] = await engine.analyse({ startFen, moves: game.moves.map(toUci), limit: { milliseconds }, lines: 1 }, signal);
    if (!line) throw new Error('El motor no ha respondido');
    return line;
  }

  async moved(): Promise<void> {
    const { game, signal, draw, play } = this.#table;
    const { goal } = this.#ending;
    this.ready = false;
    this.arrow = [];
    this.buttons = {};
    if (this.#ended(false)) return;
    this.html = '<p>Responde la máquina…</p>';
    draw();
    try {
      let line = await this.#look(QUICK);
      // Decir que se ha escapado exige comprobarlo con más tiempo.
      if (isLost(goal, winChance(line.score))) {
        line = await this.#look(QUICK * 4);
        if (signal.aborted) return;
        if (isLost(goal, winChance(line.score))) return this.#failed(goal === 'draw' ? 'Con esa jugada el peón acaba coronando.' : 'Después de esa jugada ya no se puede ganar.');
      }
      if (signal.aborted) return;
      await play(parseUci(game.position, line.moves[0]!));
    } catch (error) {
      if (signal.aborted) return;
      this.#stop('<p>La máquina no responde.</p>', { undo: 'Deshacer' });
      throw error;
    }
    if (signal.aborted || this.#ended(true)) return;
    this.#turn();
  }

  async act(name: string): Promise<void> {
    const { engine, game, startFen, signal, back, draw } = this.#table;
    if (name === 'again') return this.#options.onAgain();
    if (name === 'leave') return this.#options.onLeave();
    if (name === 'hint') {
      this.#helped = true;
      const count = game.moves.length;
      // La primera vez señala la figura; la segunda, también la casilla.
      if (this.#clue) this.arrow = [this.#clue.from, this.#clue.to];
      else {
        const move = parseUci(game.position, await hint(engine, { startFen, moves: game.moves.map(toUci) }, signal));
        // Se puede mover mientras se calcula.
        if (signal.aborted || !this.ready || game.moves.length !== count) return;
        this.#clue = move;
        this.arrow = [move.from];
      }
      return draw();
    }
    if (name === 'restart') this.#helped = false;
    // Tras un fallo solo está la jugada propia; en su turno, también la respuesta.
    back(name === 'restart' ? game.moves.length : game.position.turn === this.color ? 2 : 1);
    this.#turn();
  }
}
