import { CHALLENGES, MAX_STARS, PER_WORLD, WORLDS, starsFor, worldOf } from '../challenges/challenges.ts';
import { opposite, parseFen, parseUci, sameMove } from '../rules/index.ts';
import type { Color, Move, Square } from '../rules/index.ts';
import type { Lesson, Table } from './lessons.ts';

export interface ChallengeOptions {
  readonly onSolved: (stars: number) => void;
  readonly onNext: () => void;
  readonly onMap: () => void;
  /** Lo que se espera para que se vea una jugada. Las pruebas lo quitan. */
  readonly pause?: number;
}

export const starsHtml = (count: number): string =>
  `<span class="stars" role="img" aria-label="${count} de ${MAX_STARS} estrellas">${Array.from({ length: MAX_STARS }, (_, i) => `<i class="${i < count ? 'on' : ''}"></i>`).join('')}</span>`;

/** Un reto del mapa: encontrar todas las jugadas de la solución. El rival contesta con las suyas. */
export class ChallengeLesson implements Lesson {
  readonly color: Color;
  readonly startFen: string;
  readonly title: string;
  html: string;
  buttons: Record<string, string> = {};
  ready = false;
  arrow: Square[] = [];
  readonly #index: number;
  readonly #moves: readonly string[];
  readonly #goal: string;
  readonly #options: ChallengeOptions;
  #table!: Table;
  /** Fallos y pistas: cada uno quita una estrella. */
  #faults = 0;
  /** Repetir uno ya superado empieza de cero; tras ver la solución, no. */
  #solved = false;

  constructor(index: number, options: ChallengeOptions) {
    const { fen, moves } = CHALLENGES[index]!;
    this.#index = index;
    this.#moves = moves;
    this.#goal = WORLDS[worldOf(index)]!.goal;
    this.#options = options;
    this.startFen = fen;
    // En la posición guardada le toca al rival.
    this.color = opposite(parseFen(fen).turn);
    this.title = index % PER_WORLD === PER_WORLD - 1 ? 'Reto final' : `Reto ${index % PER_WORLD + 1}`;
    this.html = `<p>${this.#goal}</p>`;
  }

  async start(table: Table): Promise<void> {
    this.#table = table;
    if (await this.#reply()) this.#turn(this.html);
  }

  /** Juega la jugada siguiente de la solución. Devuelve false si se ha salido mientras tanto. */
  async #reply(): Promise<boolean> {
    const { signal, play } = this.#table;
    await new Promise((done) => setTimeout(done, this.#options.pause ?? 450));
    if (signal.aborted) return false;
    await play(this.#next());
    return !signal.aborted;
  }

  #next(): Move {
    const { game } = this.#table;
    return parseUci(game.position, this.#moves[game.moves.length]!);
  }

  #turn(html: string): void {
    this.ready = true;
    this.arrow = [];
    this.html = html;
    this.buttons = { hint: 'Pista', solve: 'Ver la solución', map: 'Mapa' };
    this.#table.draw();
  }

  async moved(move: Move): Promise<void> {
    const { game, signal, draw, back } = this.#table;
    const ply = game.moves.length - 1;
    const best = parseUci(game.positions[ply]!, this.#moves[ply]!);
    this.ready = false;
    this.arrow = [];
    // Puede haber más de un mate: vale cualquiera.
    const mate = game.status.kind === 'checkmate';
    if (!mate && !sameMove(best, move)) {
      this.#faults++;
      this.html = '<h3 class="mistake">No es esa</h3>';
      this.buttons = {};
      draw();
      await new Promise((done) => setTimeout(done, (this.#options.pause ?? 450) * 2));
      if (signal.aborted) return;
      back(1);
      return this.#turn(this.html);
    }
    if (mate || game.moves.length === this.#moves.length) {
      const stars = starsFor(this.#faults);
      this.#solved = true;
      this.#options.onSolved(stars);
      const last = this.#index % PER_WORLD === PER_WORLD - 1;
      this.html = `${starsHtml(stars)}<h3 class="excellent">${last ? 'Mundo superado' : stars === MAX_STARS ? 'Perfecto' : 'Conseguido'}</h3>`;
      this.buttons = last ? { map: 'Volver al mapa', again: 'Repetir' } : { next: 'Siguiente', map: 'Mapa', ...(stars < MAX_STARS && { again: 'Repetir' }) };
      return draw();
    }
    this.html = '<h3 class="good">Bien, sigue</h3>';
    this.buttons = {};
    draw();
    if (await this.#reply()) this.#turn(this.html);
  }

  async act(name: string): Promise<void> {
    const { game, signal, back, draw } = this.#table;
    if (name === 'next') return this.#options.onNext();
    if (name === 'map') return this.#options.onMap();
    if (name === 'hint') {
      const { from, to } = this.#next();
      // La primera vez señala la figura; la segunda, también la casilla.
      if (this.arrow.length < 2) this.#faults++;
      this.arrow = this.arrow.length === 0 ? [from] : [from, to];
      return draw();
    }
    if (name === 'again') {
      if (this.#solved) this.#faults = 0;
      this.#solved = false;
      back(game.moves.length - 1);
      return this.#turn(`<p>${this.#goal}</p>`);
    }
    // Ver la solución no supera el reto, y al hacerlo después queda en una estrella.
    this.ready = false;
    this.arrow = [];
    this.buttons = {};
    this.html = '<p>Así era:</p>';
    draw();
    while (game.moves.length < this.#moves.length) if (!(await this.#reply())) return;
    this.#faults = MAX_STARS;
    this.html = '<p>Hazlo tú para superar el reto.</p>';
    this.buttons = { again: 'Hacerlo yo', map: 'Mapa' };
    if (!signal.aborted) draw();
  }
}
