import { applyMove, fileOf, isCapture, isEnPassant, isInCheck, legalMoves, rankOf } from '../rules/index.ts';
import type { Color, Move, PieceType, Position, Square } from '../rules/index.ts';
import type { CaptureStyle, MoveStyle } from './effects.ts';
import { pieceOrigins } from './origins.ts';

interface Unit { kind: PieceType; readonly color: Color; readonly box: HTMLElement; /** El dibujo, que salta y se inclina sin mover la caja. */ readonly art: SVGSVGElement }
export interface PlayOptions { readonly playable: boolean; /** Se ha soltado en su sitio: ya no tiene que viajar. */ readonly dropped?: boolean }

const SMOOTH = 'cubic-bezier(.3, .1, .2, 1)';
const drawing = (kind: PieceType, color: Color): string => `<svg class="figure" aria-hidden="true"><use href="#${color}${kind}" /></svg>`;
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * El tablero: casillas, figuras, señales, toques y animaciones. Todo va en porcentajes, así que el tamaño lo decide
 * la hoja de estilos, y solo se animan `transform` y `opacity`, que no obligan a recolocar la página.
 */
export class Board {
  move: MoveStyle = 'caracter';
  capture: CaptureStyle = 'corte';
  /** Hay una partida en marcha; en las demás pantallas los toques no hacen nada. */
  #active = false;
  readonly #host: HTMLElement;
  readonly #cells: HTMLElement[] = [];
  readonly #pieces: HTMLElement;
  readonly #onMove: (moves: readonly Move[], dropped: boolean) => void;
  readonly #onCursor: (square: Square) => void;
  readonly #units = new Map<Square, Unit>();
  /** Lo que solo existe mientras dura una animación: mitades, trozos y estelas. */
  readonly #scraps = new Set<Element>();
  readonly #running = new Set<Animation>();
  #position: Position | null = null;
  #last: Move | null = null;
  #playable = false;
  #selected: Square | null = null;
  #moves: Move[] = [];
  #hint: readonly Square[] = [];
  #cursor: Square | null = null;
  #over: Square | null = null;
  #seat: Color = 'w';
  /** Una figura va de camino: el jaque no se señala hasta que llega. */
  #flying = false;
  /** Cambia al colocar otra posición; lo que estuviera a medias se entera y se detiene. */
  #run = 0;
  #press: { id: number; x: number; y: number; rect: DOMRect; square: Square | null; again: boolean; dragging: boolean } | null = null;

  constructor(host: HTMLElement, onMove: (moves: readonly Move[], dropped: boolean) => void, onCursor: (square: Square) => void) {
    this.#host = host;
    this.#onMove = onMove;
    this.#onCursor = onCursor;
    host.innerHTML = `<div class="cells">${'<i></i>'.repeat(64)}</div><div class="pieces"></div>`;
    this.#pieces = host.querySelector('.pieces')!;
    this.#cells.push(...host.querySelectorAll<HTMLElement>('i'));
    this.#label();
    host.addEventListener('pointerdown', (event) => this.#down(event));
    host.addEventListener('pointermove', (event) => this.#drag(event));
    host.addEventListener('pointerup', (event) => this.#up(event));
    host.addEventListener('pointercancel', () => this.#release());
    host.addEventListener('keydown', (event) => this.#key(event));
    host.addEventListener('blur', () => { this.#cursor = null; this.#mark(); });
    host.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  set active(on: boolean) {
    this.#active = on;
    this.#host.tabIndex = on ? 0 : -1;
    this.#host.toggleAttribute('data-active', on);
  }

  // Posición

  /** Coloca una posición de golpe; con `entrance`, las figuras van cayendo en su sitio. */
  set(position: Position, last: Move | null, playable: boolean, entrance = false): void {
    this.#halt();
    this.#units.clear();
    this.#pieces.replaceChildren();
    position.board.forEach((piece, square) => {
      if (piece) this.#place(piece.type, piece.color, square);
    });
    this.#settle(position, last, playable);
    if (!entrance) return;
    for (const [square, { art }] of this.#units) {
      const wait = 120 + fileOf(square) * 28 + Math.min(rankOf(square), 7 - rankOf(square)) * 60;
      void this.#animate(art, [{ transform: 'translateY(-70%)', opacity: 0 }, { transform: 'translateY(4%)', opacity: 1, offset: 0.75 }, { transform: 'none' }], 360, 'ease-in', wait);
    }
  }

  /** Pasa a otra posición llevando cada figura a su sitio: para deshacer, repetir y mirar. */
  go(position: Position, last: Move | null, playable: boolean): void {
    const before = this.#position;
    if (!before) return this.set(position, last, playable);
    this.#halt();
    const moved = new Map([...pieceOrigins(before, position)].map(([to, from]) => [to, { from, unit: this.#units.get(from)! }]));
    for (const { from } of moved.values()) this.#units.delete(from);
    position.board.forEach((piece, square) => {
      const here = this.#units.get(square);
      const guest = moved.get(square);
      if (guest) {
        here?.box.remove();
        this.#units.set(square, guest.unit);
        if (guest.unit.kind !== piece!.type) this.#dress(guest.unit, piece!.type);
        void this.#slide(guest.unit, guest.from, square, 220);
      } else if (here?.color !== piece?.color || here?.kind !== piece?.type) {
        here?.box.remove();
        this.#units.delete(square);
        if (piece) void this.#animate(this.#place(piece.type, piece.color, square).art, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], 200);
      }
    });
    this.#settle(position, last, playable);
  }

  /** Corta lo que esté a medias y deja cada figura en su casilla. */
  #halt(): void {
    this.#run++;
    this.#flying = false;
    this.#over = null;
    for (const animation of this.#running) animation.cancel();
    this.#running.clear();
    for (const scrap of this.#scraps) scrap.remove();
    this.#scraps.clear();
    for (const [square, unit] of this.#units) {
      const kind = this.#position?.board[square]?.type;
      if (kind && kind !== unit.kind) this.#dress(unit, kind);
      unit.art.style.transform = '';
      unit.box.classList.remove('lift', 'high');
      unit.box.style.transform = this.#at(square);
    }
  }

  #place(kind: PieceType, color: Color, square: Square): Unit {
    const box = document.createElement('b');
    box.innerHTML = drawing(kind, color);
    box.style.transform = this.#at(square);
    this.#pieces.append(box);
    const unit = { kind, color, box, art: box.firstElementChild as SVGSVGElement };
    this.#units.set(square, unit);
    return unit;
  }

  #dress(unit: Unit, kind: PieceType): void {
    unit.kind = kind;
    unit.art.firstElementChild!.setAttribute('href', `#${unit.color}${kind}`);
  }

  #settle(position: Position, last: Move | null, playable: boolean): void {
    this.#position = position;
    this.#last = last;
    this.#playable = playable;
    this.#hint = [];
    this.#select(null);
  }

  /** Columna y fila en pantalla, contando desde arriba a la izquierda. */
  #cell(square: Square): readonly [column: number, row: number] {
    return this.#seat === 'w' ? [fileOf(square), 7 - rankOf(square)] : [7 - fileOf(square), rankOf(square)];
  }

  #at(square: Square): string {
    const [column, row] = this.#cell(square);
    return `translate(${column * 100}%, ${row * 100}%)`;
  }

  // Jugadas

  /** Anima una jugada legal desde la posición que se ve. */
  async play(move: Move, { playable, dropped = false }: PlayOptions): Promise<void> {
    this.#halt();
    const run = this.#run;
    const before = this.#position!;
    const after = applyMove(before, move);
    const taken = isEnPassant(before, move) ? move.to + (before.turn === 'w' ? -8 : 8) : move.to;
    const victim = isCapture(before, move) ? this.#units.get(taken) : undefined;
    if (victim) {
      this.#units.delete(taken);
      this.#scraps.add(victim.box);
    }
    const travels = [...pieceOrigins(before, after)].map(([to, from]) => ({ to, from, unit: this.#units.get(from)! }));
    for (const { from } of travels) this.#units.delete(from);
    for (const { to, unit } of travels) this.#units.set(to, unit);
    this.#flying = true;
    this.#settle(after, move, playable);
    await Promise.all(travels.map(({ to, from, unit }) => (dropped && to === move.to ? this.#land(unit, to) : this.#travel(unit, from, to))));
    if (run !== this.#run) return;
    this.#flying = false;
    this.#mark();
    if (move.promotion) {
      const unit = this.#units.get(move.to)!;
      this.#dress(unit, move.promotion);
      void this.#animate(unit.art, [{ transform: 'scale(.2) rotate(-25deg)' }, { transform: 'scale(1.35)', offset: 0.6 }, { transform: 'none' }], 480, SMOOTH);
    }
    if (victim) await this.#take(victim, move);
  }

  /** Lleva la caja de una casilla a otra. */
  #slide(unit: Unit, from: Square, to: Square, ms: number, easing = SMOOTH): Promise<void> {
    unit.box.classList.add('high');
    unit.box.style.transform = this.#at(to);
    return this.#animate(unit.box, [{ transform: this.#at(from) }, { transform: this.#at(to) }], ms, easing).then(() => unit.box.classList.remove('high'));
  }

  /** Baja a su casilla una figura que se estaba arrastrando. */
  #land(unit: Unit, to: Square): Promise<void> {
    const from = unit.box.dataset.drag ?? this.#at(to);
    unit.box.style.transform = this.#at(to);
    return this.#animate(unit.box, [{ transform: from }, { transform: this.#at(to) }], 90, 'ease-out');
  }

  async #travel(unit: Unit, from: Square, to: Square): Promise<void> {
    const far = Math.hypot(fileOf(to) - fileOf(from), rankOf(to) - rankOf(from));
    const { art } = unit;
    const jump = (ms: number, height: number, size: number): Promise<unknown> => Promise.all([
      this.#slide(unit, from, to, ms, 'ease-in-out'),
      this.#animate(art, [{ transform: 'none', easing: 'ease-out' }, { transform: `translateY(-${height}%) scale(${size})`, easing: 'ease-in' }, { transform: 'none' }], ms),
    ]);
    if (this.move === 'nada') {
      unit.box.style.transform = this.#at(to);
      return;
    }
    if (this.move === 'salto') return void await jump(300 + far * 18, 45, 1.15);
    if (this.move === 'desliza') return this.#slide(unit, from, to, 190 + far * 22);

    if (unit.kind === 'n') await jump(400, 70, 1.25);
    else if (unit.kind === 'p') await jump(200 + far * 25, 12, 1.04);
    else if (unit.kind === 'b') {
      const lean = this.#cell(to)[0] > this.#cell(from)[0] ? 14 : -14;
      await Promise.all([
        this.#slide(unit, from, to, 230 + far * 24),
        this.#animate(art, [{ transform: 'none' }, { transform: `rotate(${lean}deg)`, offset: 0.4 }, { transform: 'none' }], 230 + far * 24, 'ease-in-out'),
      ]);
    } else if (unit.kind === 'r') {
      const run = this.#run;
      await this.#slide(unit, from, to, 170 + far * 26, 'cubic-bezier(.6, 0, .9, .6)');
      // La torre llega sin frenar, y el golpe lo nota todo el tablero.
      const [x, y] = [this.#cell(to)[0] - this.#cell(from)[0], this.#cell(to)[1] - this.#cell(from)[1]].map((step) => Math.sign(step) * 5);
      if (run === this.#run) void this.#animate(this.#host, [{ transform: 'none' }, { transform: `translate(${x}px, ${y}px)`, offset: 0.3 }, { transform: 'none' }], 200, 'ease-out');
    } else if (unit.kind === 'q') {
      for (const [index, delay] of [45, 90, 135].entries()) {
        const ghost = this.#scrap(unit);
        void this.#animate(ghost, [{ transform: this.#at(from), opacity: 0.4 - index * 0.1 }, { transform: this.#at(to), opacity: 0 }], 260 + far * 24, SMOOTH, delay).then(() => this.#drop(ghost));
      }
      await this.#slide(unit, from, to, 220 + far * 24);
    } else await jump(360, 10, 1.3);
  }

  /** Copia de una figura que solo vive durante una animación. */
  #scrap({ kind, color, box }: Unit): HTMLElement {
    const copy = document.createElement('b');
    copy.innerHTML = drawing(kind, color);
    copy.style.transform = box.style.transform;
    this.#scraps.add(copy);
    this.#pieces.prepend(copy);
    return copy;
  }

  #drop(scrap: Element): void {
    this.#scraps.delete(scrap);
    scrap.remove();
  }

  /** Quita la figura capturada. */
  async #take(unit: Unit, { from, to }: Move): Promise<void> {
    const { box, art } = unit;
    const [x, y] = [0, 1].map((axis) => Math.sign(this.#cell(to)[axis]! - this.#cell(from)[axis]!)) as [number, number];
    box.classList.add('high');
    if (this.capture === 'nada') await this.#animate(art, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.7)' }], 180);
    else if (this.capture === 'vuelo') {
      await this.#animate(art, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: `translate(${(x || 0.4) * 260}%, ${y * 200 - 90}%) rotate(${(x || 1) * 400}deg) scale(1.3)`, opacity: 0 }], 520, 'cubic-bezier(.2, .6, .5, 1)');
    } else {
      const parts = this.capture === 'corte'
        // El corte sigue la dirección del golpe y cada mitad cae hacia su lado.
        ? [-1, 1].map((side) => ({
          clip: side < 0 ? 'polygon(0 0, 62% 0, 38% 100%, 0 100%)' : 'polygon(62% 0, 100% 0, 100% 100%, 38% 100%)',
          to: `translate(${side * 55 + x * 25}%, ${y * 25 + 20}%) rotate(${side * 28}deg)`, ms: 440,
        }))
        : Array.from({ length: 16 }, (_, i) => {
          const [column, row] = [i % 4, i >> 2];
          return {
            clip: `inset(${row * 25}% ${75 - column * 25}% ${75 - row * 25}% ${column * 25}%)`,
            to: `translate(${(column - 1.5) * 55 + x * 70 + (Math.random() - 0.5) * 50}%, ${(row - 1.5) * 50 + y * 70 + 25}%) rotate(${(Math.random() - 0.5) * 240}deg) scale(.7)`, ms: 420 + Math.random() * 140,
          };
        });
      const pieces = parts.map((part) => {
        const piece = art.cloneNode(true) as SVGSVGElement;
        piece.style.clipPath = part.clip;
        return { piece, ...part };
      });
      box.replaceChildren(...pieces.map(({ piece }) => piece));
      await Promise.all(pieces.map(({ piece, to: end, ms }) => this.#animate(piece, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.45 }, { transform: end, opacity: 0 }], ms, 'cubic-bezier(.15, .7, .4, 1)')));
    }
    this.#drop(box);
  }

  /** Mate: el golpe recorre el tablero y el rey cae. */
  async finish(loser: Color): Promise<void> {
    const entry = [...this.#units].find(([, unit]) => unit.color === loser && unit.kind === 'k');
    if (!entry || calm()) return;
    const [at, { art }] = entry;
    const run = this.#run;
    for (const [square, unit] of this.#units) {
      if (square === at) continue;
      const far = Math.hypot(fileOf(square) - fileOf(at), rankOf(square) - rankOf(at));
      void this.#animate(unit.art, [{ transform: 'none' }, { transform: 'translateY(-22%)', offset: 0.4 }, { transform: 'none' }], 320, 'ease-in-out', far * 60);
    }
    const fallen = 'rotate(86deg)';
    await this.#animate(art, [{ transform: 'none' }, { transform: 'rotate(-9deg)', offset: 0.3 }, { transform: fallen, offset: 0.75, easing: 'ease-out' }, { transform: 'rotate(78deg)', offset: 0.87 }, { transform: fallen }], 900, 'ease-in');
    if (run === this.#run) art.style.transform = fallen;
  }

  #animate(element: Element, frames: Keyframe[], ms: number, easing = 'ease', wait = 0): Promise<void> {
    if (calm()) return Promise.resolve();
    const animation = element.animate(frames, { duration: ms, easing, delay: wait, fill: 'backwards' });
    this.#running.add(animation);
    // Al cortarla, la promesa se rechaza: quien espera compara `#run` y se detiene.
    return animation.finished.then(() => { this.#running.delete(animation); }, () => {});
  }

  // Orientación

  /** Pone abajo un color, sin recorrido. */
  face(color: Color): void {
    if (color === this.#seat) return;
    this.#halt();
    this.#seat = color;
    for (const [square, { box }] of this.#units) box.style.transform = this.#at(square);
    this.#label();
    this.#mark();
  }

  /** Gira el tablero hasta poner abajo un color. Las figuras giran al revés para no quedar boca abajo. */
  async turn(color: Color): Promise<void> {
    if (color === this.#seat) return;
    this.face(color);
    const spin = [560, 'cubic-bezier(.6, 0, .2, 1)'] as const;
    for (const { art } of this.#units.values()) void this.#animate(art, [{ transform: 'rotate(-180deg)' }, { transform: 'none' }], ...spin);
    await this.#animate(this.#host, [{ transform: 'rotate(180deg)' }, { transform: 'rotate(90deg) scale(.86)' }, { transform: 'none' }], ...spin);
  }

  // Señales y toques

  /** Señala la figura que conviene mover y, si se da, también el destino. */
  hint(...squares: Square[]): void {
    this.#select(null);
    this.#hint = squares;
    this.#mark();
  }

  #select(square: Square | null): void {
    this.#selected = square;
    this.#moves = square === null ? [] : legalMoves(this.#position!, square);
    if (square !== null) this.#hint = [];
    this.#mark();
  }

  /** La casilla que se ve en cada hueco. Al girar medio tablero los colores coinciden: solo cambian las letras. */
  #squareOf(index: number): Square {
    return this.#seat === 'w' ? (7 - (index >> 3)) * 8 + (index & 7) : (index >> 3) * 8 + 7 - (index & 7);
  }

  #label(): void {
    this.#cells.forEach((cell, index) => {
      const square = this.#squareOf(index);
      if (index % 8 === 0) cell.dataset.rank = String(rankOf(square) + 1);
      if (index > 55) cell.dataset.file = 'abcdefgh'[fileOf(square)]!;
    });
  }

  #mark(): void {
    const position = this.#position;
    if (!position) return;
    const names = new Map<Square, string>();
    const goals = new Set<Square>();
    const add = (square: Square, name: string): void => { names.set(square, `${names.get(square) ?? ''} ${name}`); };
    if (this.#last) for (const at of [this.#last.from, this.#last.to]) add(at, 'last');
    if (!this.#flying && isInCheck(position)) add(position.board.findIndex((piece) => piece?.type === 'k' && piece.color === position.turn), 'check');
    // Debajo de una figura el punto no se vería: ahí va el marco.
    this.#hint.forEach((at, i) => add(at, i === 0 || this.#position!.board[at] ? 'chosen' : 'target'));
    if (this.#selected !== null) add(this.#selected, 'chosen');
    for (const move of this.#moves) if (!goals.has(move.to)) {
      // Al coronar hay cuatro jugadas a la misma casilla.
      goals.add(move.to);
      add(move.to, isCapture(position, move) ? 'prey' : 'target');
    }
    if (this.#cursor !== null) add(this.#cursor, 'cursor');
    if (this.#over !== null) add(this.#over, 'over');
    this.#cells.forEach((cell, index) => {
      const name = names.get(this.#squareOf(index))?.trim() ?? '';
      if (cell.className !== name) cell.className = name;
    });
  }

  /** Juega a esa casilla si se puede. Al coronar hay varias jugadas y elige la interfaz. */
  #attempt(to: Square | null, dropped: boolean): boolean {
    const moves = this.#moves.filter((move) => move.to === to);
    if (moves.length === 0) return false;
    if (moves.length > 1 && dropped) this.#return(moves[0]!.from);
    this.#onMove(moves, dropped && moves.length === 1);
    return true;
  }

  #owns(square: Square | null): square is Square {
    return square !== null && this.#playable && this.#position?.board[square]?.color === this.#position?.turn;
  }

  #key(event: KeyboardEvent): void {
    if (!this.#active) return;
    const step = { ArrowUp: 8, ArrowDown: -8, ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      const [from, way] = [this.#cursor, this.#seat === 'w' ? step : -step];
      if (from === null) this.#cursor = this.#seat === 'w' ? 12 : 52;
      else if (from + way >= 0 && from + way < 64 && (Math.abs(way) === 8 || rankOf(from) === rankOf(from + way))) this.#cursor = from + way;
      this.#mark();
      this.#onCursor(this.#cursor!);
    } else if ((event.key === 'Enter' || event.key === ' ') && this.#cursor !== null) {
      event.preventDefault();
      if (!this.#attempt(this.#cursor, false)) this.#select(this.#owns(this.#cursor) && this.#cursor !== this.#selected ? this.#cursor : null);
    } else if (event.key === 'Escape') this.#select(null);
  }

  #squareUnder({ clientX, clientY }: PointerEvent, { left, top, width }: DOMRect): Square | null {
    const [column, row] = [Math.floor((clientX - left) / width * 8), Math.floor((clientY - top) / width * 8)];
    return column >= 0 && column < 8 && row >= 0 && row < 8 ? this.#squareOf(row * 8 + column) : null;
  }

  #down(event: PointerEvent): void {
    if (!this.#active || !this.#position || this.#press || !event.isPrimary || event.button !== 0) return;
    this.#cursor = null;
    const rect = this.#host.getBoundingClientRect();
    const under = this.#squareUnder(event, rect);
    const target = under !== null && this.#moves.some(({ to }) => to === under);
    const own = !target && this.#owns(under);
    this.#press = { id: event.pointerId, x: event.clientX, y: event.clientY, rect, square: target || own ? under : null, again: own && under === this.#selected, dragging: false };
    if (own) this.#select(under);
    else if (!target) this.#select(null);
    this.#host.setPointerCapture(event.pointerId);
  }

  #drag(event: PointerEvent): void {
    const press = this.#press;
    if (!press || press.id !== event.pointerId) return;
    const touch = event.pointerType !== 'mouse';
    if (!press.dragging && Math.hypot(event.clientX - press.x, event.clientY - press.y) < (touch ? 10 : 5)) return;
    press.dragging = true;
    const unit = press.square !== null && press.square === this.#selected ? this.#units.get(press.square) : undefined;
    if (!unit) return;
    const { left, top, width } = press.rect;
    const place = (at: number, start: number): number => (Math.max(-0.5, Math.min(8.5, (at - start) / width * 8)) - 0.5) * 100;
    unit.box.classList.add('lift', 'high');
    // Con el dedo se levanta más, para que no la tape.
    unit.box.classList.toggle('touch', touch);
    unit.box.style.transform = unit.box.dataset.drag = `translate(${place(event.clientX, left)}%, ${place(event.clientY, top)}%)`;
    const over = this.#squareUnder(event, press.rect);
    const goal = this.#moves.some(({ to }) => to === over) ? over : null;
    if (goal !== this.#over) {
      this.#over = goal;
      this.#mark();
    }
  }

  #up(event: PointerEvent): void {
    const press = this.#press;
    if (!press || press.id !== event.pointerId) return;
    const dragged = press.dragging && press.square === this.#selected;
    const square = this.#squareUnder(event, press.rect);
    this.#press = null;
    this.#over = null;
    if ((dragged || square === press.square) && this.#attempt(square, dragged)) return;
    if (dragged) this.#return(press.square);
    if (press.again && !press.dragging) this.#select(null);
    else this.#mark();
  }

  #release(): void {
    const square = this.#press?.square ?? null;
    const dragging = this.#press?.dragging;
    this.#press = null;
    this.#over = null;
    if (dragging) this.#return(square);
    this.#mark();
  }

  /** Devuelve a su casilla una figura arrastrada que no se ha jugado. */
  #return(square: Square | null): void {
    const unit = square === null ? undefined : this.#units.get(square);
    if (!unit || square === null) return;
    unit.box.classList.remove('lift');
    void this.#land(unit, square).then(() => unit.box.classList.remove('high'));
  }
}
