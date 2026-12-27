import { fileOf, isCapture, isInCheck, legalMoves, rankOf, squareName } from '../rules/index.ts';
import type { Color, Move, Position, Promotion, Square } from '../rules/index.ts';
import { flipCell, pieceOrigins, squareAt } from './layout.ts';
import { PIECE_NAMES, figureHtml, pieceName } from './pieces.ts';

export interface BoardView {
  readonly position: Position;
  readonly lastMove: Move | null;
  /** Quién está abajo. */
  readonly bottom: Color;
  /** Si se pueden mover las piezas de quien tiene el turno. */
  readonly playable: boolean;
}

interface Press {
  readonly pointer: number;
  readonly square: Square;
  readonly x: number;
  readonly y: number;
  readonly touch: boolean;
  /** La pieza ya estaba elegida: si no se arrastra, tocarla otra vez la suelta. */
  readonly again: boolean;
  /** La figura que se arrastra, o null si se pulsa una casilla de destino. */
  readonly figure: HTMLElement | null;
  dragging: boolean;
}

/** Cuánto hay que mover el puntero para que sea arrastrar y no tocar, en píxeles. */
const DRAG_THRESHOLD = { mouse: 4, touch: 9 };

const PROMOTIONS: readonly Promotion[] = ['q', 'n', 'r', 'b'];

/** Tablero: pinta una posición y avisa de las jugadas legales que elige la persona. */
export class Board {
  readonly element = document.createElement('div');
  readonly #onMove: (move: Move) => void;
  readonly #cells: HTMLButtonElement[] = [];
  readonly #figures = new Map<Square, HTMLElement>();
  #view: BoardView | null = null;
  #selected: Square | null = null;
  #moves: Move[] = [];
  #press: Press | null = null;
  #focusCell = 60;
  #promotion: HTMLElement | null = null;

  constructor(onMove: (move: Move) => void) {
    this.#onMove = onMove;
    const { element } = this;
    element.className = 'board';
    element.setAttribute('role', 'group');
    element.setAttribute('aria-label', 'Tablero');
    for (let index = 0; index < 64; index++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = (index + (index >> 3)) % 2 === 0 ? 'cell light' : 'cell dark';
      cell.addEventListener('focus', () => this.#moveFocus(index));
      cell.addEventListener('click', (event) => {
        // Con ratón o dedo ya responde `pointerup`; aquí llegan el teclado y los lectores de pantalla.
        if (event.detail === 0) this.#activate(this.#squareOf(index));
      });
      this.#cells.push(cell);
    }
    element.append(...this.#cells);
    element.addEventListener('pointerdown', (event) => this.#pointerDown(event));
    element.addEventListener('pointermove', (event) => this.#pointerMove(event));
    element.addEventListener('pointerup', (event) => this.#pointerUp(event));
    element.addEventListener('pointercancel', () => this.#cancelPress());
    element.addEventListener('keydown', (event) => this.#keyDown(event));
    element.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  show(view: BoardView): void {
    const previous = this.#view;
    this.#cancelPress();
    this.#closePromotion();
    this.#view = view;
    if (previous?.position !== view.position) this.#moveFigures(previous?.position ?? null, view.position);
    this.#select(null);
    for (const [square, figure] of this.#figures) this.#place(figure, square);
  }

  #squareOf(cell: number): Square {
    return flipCell(cell, this.#view?.bottom ?? 'w');
  }

  #place(figure: HTMLElement, square: Square): void {
    const cell = flipCell(square, this.#view!.bottom);
    figure.style.transform = `translate(${(cell & 7) * 100}%, ${(cell >> 3) * 100}%)`;
    // Las figuras son altas: las de delante tapan a las de detrás.
    figure.style.setProperty('--row', String(cell >> 3));
  }

  #moveFigures(before: Position | null, after: Position): void {
    const origins = before ? pieceOrigins(before, after) : new Map<Square, Square>();
    const old = new Map(this.#figures);
    this.#figures.clear();
    after.board.forEach((piece, square) => {
      if (!piece) return;
      const same = before?.board[square];
      const stays = same?.type === piece.type && same.color === piece.color;
      const from = stays ? square : origins.get(square);
      const figure = (from === undefined ? undefined : old.get(from)) ?? this.#createFigure();
      if (from !== undefined) old.delete(from);
      const kind = piece.color + piece.type;
      if (figure.dataset.kind !== kind) {
        figure.dataset.kind = kind;
        figure.innerHTML = figureHtml(piece.type, piece.color);
      }
      figure.classList.toggle('moving', !stays);
      this.#figures.set(square, figure);
    });
    for (const figure of old.values()) this.#remove(figure);
  }

  /** Retira una figura capturada cuando acaba de desvanecerse. */
  #remove(figure: HTMLElement): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      figure.remove();
      return;
    }
    figure.classList.add('gone');
    figure.addEventListener('animationend', () => figure.remove(), { once: true });
  }

  #createFigure(): HTMLElement {
    const figure = document.createElement('div');
    figure.className = 'piece';
    this.element.append(figure);
    return figure;
  }

  #select(square: Square | null): void {
    this.#selected = square;
    this.#moves = square === null ? [] : legalMoves(this.#view!.position, square);
    for (const [at, figure] of this.#figures) figure.classList.toggle('lifted', at === square);
    this.#paintCells();
  }

  #paintCells(): void {
    const { position, lastMove, bottom } = this.#view!;
    const king = isInCheck(position)
      ? position.board.findIndex((piece) => piece?.type === 'k' && piece.color === position.turn)
      : -1;
    this.#cells.forEach((cell, index) => {
      const square = flipCell(index, bottom);
      const piece = position.board[square];
      const move = this.#moves.find(({ to }) => to === square);
      const capture = move !== undefined && isCapture(position, move);
      cell.classList.toggle('last', square === lastMove?.from || square === lastMove?.to);
      cell.classList.toggle('selected', square === this.#selected);
      cell.classList.toggle('check', square === king);
      cell.classList.toggle('target', move !== undefined && !capture);
      cell.classList.toggle('target-capture', capture);
      cell.classList.toggle('grab', this.#canMove(square));
      cell.classList.remove('over');
      cell.dataset.file = index >= 56 ? 'abcdefgh'.charAt(fileOf(square)) : '';
      cell.dataset.rank = index % 8 === 0 ? String(rankOf(square) + 1) : '';
      cell.tabIndex = index === this.#focusCell ? 0 : -1;
      cell.setAttribute('aria-pressed', String(square === this.#selected));
      cell.setAttribute('aria-label', [
        squareName(square),
        piece ? pieceName(piece) : 'vacía',
        ...(square === king ? ['en jaque'] : []),
        ...(move ? ['destino posible'] : []),
      ].join(', '));
    });
  }

  #canMove(square: Square): boolean {
    const { position, playable } = this.#view!;
    return playable && position.board[square]?.color === position.turn;
  }

  /** Tocar una casilla: elige una pieza, la suelta o la lleva a su destino. */
  #activate(square: Square): void {
    if (this.#moves.some(({ to }) => to === square)) this.#moveTo(square);
    else this.#select(this.#canMove(square) && square !== this.#selected ? square : null);
  }

  #moveTo(square: Square): void {
    const moves = this.#moves.filter(({ to }) => to === square);
    const [move] = moves;
    if (moves.length > 1) this.#askPromotion(moves);
    else if (move) this.#onMove(move);
  }

  // Ratón y dedo

  #squareUnder(event: PointerEvent): Square | null {
    const box = this.element.getBoundingClientRect();
    return squareAt(event.clientX - box.left, event.clientY - box.top, box.width, this.#view!.bottom);
  }

  #pointerDown(event: PointerEvent): void {
    if (!this.#view || this.#promotion || this.#press || !event.isPrimary || event.button !== 0) return;
    const square = this.#squareUnder(event);
    if (square === null) return;
    const movable = this.#canMove(square);
    if (!movable && !this.#moves.some(({ to }) => to === square)) {
      this.#select(null);
      return;
    }
    const again = square === this.#selected;
    if (movable && !again) this.#select(square);
    this.#press = {
      pointer: event.pointerId,
      square,
      x: event.clientX,
      y: event.clientY,
      touch: event.pointerType !== 'mouse',
      again,
      figure: movable ? this.#figures.get(square) ?? null : null,
      dragging: false,
    };
    this.element.setPointerCapture(event.pointerId);
  }

  #pointerMove(event: PointerEvent): void {
    const press = this.#press;
    if (!press?.figure || event.pointerId !== press.pointer) return;
    if (!press.dragging) {
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
      if (moved < (press.touch ? DRAG_THRESHOLD.touch : DRAG_THRESHOLD.mouse)) return;
      press.dragging = true;
      press.figure.classList.add('dragging');
      this.element.classList.add('is-dragging');
    }
    const box = this.element.getBoundingClientRect();
    const half = box.width / 16;
    const x = event.clientX - box.left - half;
    // Con el dedo, la figura crece y sube para que no quede tapada.
    const y = event.clientY - box.top - half * (press.touch ? 2 : 1);
    press.figure.style.transform = `translate(${x}px, ${y}px) scale(${press.touch ? 1.5 : 1.12})`;
    const over = this.#squareUnder(event);
    this.#cells.forEach((cell, index) => {
      cell.classList.toggle('over', this.#squareOf(index) === over && this.#moves.some(({ to }) => to === over));
    });
  }

  #pointerUp(event: PointerEvent): void {
    const press = this.#press;
    if (!press || event.pointerId !== press.pointer) return;
    const square = this.#squareUnder(event);
    this.#cancelPress();
    const isTarget = this.#moves.some(({ to }) => to === square);
    if (square !== null && isTarget && (press.dragging || square === press.square)) this.#moveTo(square);
    else if (!press.dragging && press.again && square === press.square) this.#select(null);
  }

  /** Termina la pulsación y devuelve la figura a su casilla. */
  #cancelPress(): void {
    const press = this.#press;
    if (!press) return;
    this.#press = null;
    if (this.element.hasPointerCapture(press.pointer)) this.element.releasePointerCapture(press.pointer);
    this.element.classList.remove('is-dragging');
    for (const cell of this.#cells) cell.classList.remove('over');
    if (press.figure && press.dragging) {
      press.figure.classList.remove('dragging');
      this.#place(press.figure, press.square);
    }
  }

  // Teclado

  #moveFocus(index: number): void {
    this.#cells[this.#focusCell]!.tabIndex = -1;
    this.#focusCell = index;
    this.#cells[index]!.tabIndex = 0;
  }

  #keyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.#promotion) {
        this.#closePromotion();
        this.#cells[this.#focusCell]!.focus();
      } else if (this.#view) {
        this.#cancelPress();
        this.#select(null);
      }
      return;
    }
    if (this.#promotion) return;
    const row = this.#focusCell >> 3;
    const column = this.#focusCell & 7;
    const next = {
      ArrowUp: [row - 1, column], ArrowDown: [row + 1, column],
      ArrowLeft: [row, column - 1], ArrowRight: [row, column + 1],
    }[event.key];
    if (!next) return;
    event.preventDefault();
    const [toRow = 0, toColumn = 0] = next;
    if (toRow >= 0 && toRow < 8 && toColumn >= 0 && toColumn < 8) this.#cells[toRow * 8 + toColumn]!.focus();
  }

  // Coronación

  #askPromotion(moves: readonly Move[]): void {
    const { position, bottom } = this.#view!;
    const cell = flipCell(moves[0]!.to, bottom);
    const fromTop = cell < 8;
    const overlay = document.createElement('div');
    overlay.className = 'promotion';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Elige la pieza de la coronación');
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) this.#closePromotion();
    });
    PROMOTIONS.forEach((type, index) => {
      const move = moves.find(({ promotion }) => promotion === type);
      if (!move) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', PIECE_NAMES[type]);
      button.innerHTML = figureHtml(type, position.turn);
      button.style.left = `${(cell & 7) * 12.5}%`;
      button.style.top = `${(fromTop ? index : 7 - index) * 12.5}%`;
      button.addEventListener('click', () => this.#onMove(move));
      overlay.append(button);
    });
    this.#promotion = overlay;
    this.element.append(overlay);
    overlay.querySelector('button')?.focus({ preventScroll: true });
  }

  #closePromotion(): void {
    if (!this.#promotion) return;
    this.#promotion.remove();
    this.#promotion = null;
    this.#select(null);
  }
}
