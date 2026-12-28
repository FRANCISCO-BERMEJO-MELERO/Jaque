import { Reviewer, isBad } from '../review/review.ts';
import type { Mark } from '../review/review.ts';
import { START_FEN, parseSan, parseUci, sameMove, toSan } from '../rules/index.ts';
import type { Color, Game, Move, Position, Square } from '../rules/index.ts';
import type { Lesson, Table } from './lessons.ts';
import { doubtfulFor } from '../openings/catalog.ts';
import type { Catalog } from '../openings/catalog.ts';

export interface PracticeOptions {
  readonly catalog: Catalog;
  /** Jugadas de la línea, en notación inglesa. */
  readonly line: readonly string[];
  readonly color: Color;
  /** Con flecha; si no, de memoria. */
  readonly guided: boolean;
  readonly sayMark: (mark: Mark, position: Position, move: Move) => string;
  /** Sigue contra la máquina desde donde acabó la línea. */
  readonly onContinue: (game: Game) => void;
  readonly onLeave: () => void;
}

/** Repetir una línea jugando un color; el otro lo juega la aplicación. */
export class PracticeLesson implements Lesson {
  readonly color: Color;
  readonly startFen = START_FEN;
  title = '';
  html = '';
  buttons: Record<string, string> = {};
  ready = false;
  arrow: Square[] = [];
  #guided: boolean;
  #line: readonly string[];
  readonly #options: PracticeOptions;
  #table!: Table;

  constructor(options: PracticeOptions) {
    this.#options = options;
    this.color = options.color;
    this.#guided = options.guided;
    this.#line = options.line;
    this.#name(undefined);
  }

  async start(table: Table): Promise<void> {
    this.#table = table;
    await this.#advance();
  }

  #name(position: Position | undefined): void {
    this.title = (position && this.#options.catalog.at(position)?.name) || this.title || 'Practicar aperturas';
  }

  /** Juega lo que le toca al otro color y prepara el turno de quien practica. */
  async #advance(): Promise<void> {
    const { game, signal } = this.#table;
    this.arrow = [];
    this.buttons = {};
    for (;;) {
      this.#name(game.position);
      const san = this.#line[game.moves.length];
      if (san === undefined) return this.#finish();
      const move = parseSan(game.position, san);
      if (game.position.turn === this.color) {
        this.ready = true;
        const text = toSan(game.position, move, 'es');
        this.html = this.#guided ? `<p>Juega <b>${text}</b>.</p>` : `<p>¿Cómo sigue la línea? Te quedan ${Math.ceil((this.#line.length - game.moves.length) / 2)}.</p>`;
        this.buttons = this.#guided ? { memory: 'De memoria' } : { hint: 'Pista' };
        if (this.#guided) this.arrow = [move.from, move.to];
        this.#table.draw();
        return;
      }
      this.ready = false;
      this.html = '<p>Responde tu rival…</p>';
      this.#table.draw();
      await this.#table.play(move);
      if (signal.aborted) return;
    }
  }

  #finish(): void {
    this.ready = false;
    this.html = `<h3 class="excellent">Línea completa</h3><p>${this.#guided ? 'Prueba ahora a repetirla de memoria.' : 'La has jugado entera de memoria.'}</p>`;
    this.buttons = { ...(this.#guided ? { memory: 'De memoria' } : { again: 'Otra vez' }), continue: 'Seguir jugando', leave: 'Catálogo' };
    this.#table.draw();
  }

  async moved(move: Move): Promise<void> {
    const { game, engine, signal, startFen } = this.#table;
    const { catalog, sayMark } = this.#options;
    const before = game.positions.at(-2)!;
    const wanted = parseSan(before, this.#line[game.moves.length - 1]!);
    this.arrow = [];
    if (sameMove(wanted, move)) return this.#advance();

    this.ready = false;
    if (catalog.has(game.position)) {
      const named = catalog.at(game.position);
      const other = named ?? catalog.towards(game.position)!;
      this.html = `<h3 class="good">Eso es otra apertura</h3><p>${named ? '' : 'Lleva a: '}${other.name}.${doubtfulFor(other) === this.color ? ' Es dudosa para ti.' : ''}</p>`;
      this.buttons = { follow: 'Seguir por ella', undo: 'Volver a la línea' };
      this.#table.draw();
      return;
    }
    this.html = '<p>No está en el catálogo. Comprobando si es buena…</p>';
    this.buttons = {};
    this.#table.draw();
    const mark = await new Reviewer(engine, game, startFen, signal).judge(game.moves.length - 1);
    if (signal.aborted) return;
    if (isBad(mark.verdict)) {
      const text = sayMark(mark, before, move);
      if (mark.reply) await this.#table.play(parseUci(game.position, mark.reply));
      if (signal.aborted) return;
      this.html = text;
    } else this.html = '<h3 class="good">Es jugable</h3><p>Aunque no es la línea que practicas.</p>';
    this.buttons = { undo: 'Volver a la línea' };
    this.#table.draw();
  }

  async act(name: string): Promise<void> {
    const { game } = this.#table;
    if (name === 'continue') return this.#options.onContinue(game);
    if (name === 'leave') return this.#options.onLeave();
    if (name === 'hint') {
      this.arrow = [parseSan(game.position, this.#line[game.moves.length]!).from];
      this.#table.draw();
      return;
    }
    if (name === 'follow') {
      this.#line = [...game.notation('en'), ...this.#options.catalog.rest(game.position)];
      return this.#advance();
    }
    if (name === 'memory') this.#guided = false;
    this.#table.back(name === 'undo' ? game.moves.length - this.#shared(game) : game.moves.length);
    await this.#advance();
  }

  /** Cuántas jugadas del principio siguen la línea. */
  #shared(game: Game): number {
    let position = game.positions[0]!;
    for (let ply = 0; ply < game.moves.length; ply++) {
      const san = this.#line[ply];
      if (san === undefined || !sameMove(parseSan(position, san), game.moves[ply]!)) return ply;
      position = game.positions[ply + 1]!;
    }
    return game.moves.length;
  }
}
