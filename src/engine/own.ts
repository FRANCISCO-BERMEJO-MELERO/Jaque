import type { Position } from '../rules/index.ts';

/**
 * El motor propio. No usa `src/rules/`, que crea una posición nueva en cada jugada: aquí se hacen y deshacen
 * sobre el mismo tablero, porque hay que mirar cientos de miles por segundo. Las pruebas comparan los dos.
 *
 * El tablero es «0x88»: 128 casillas, de las que valen las que cumplen `(casilla & 0x88) === 0`.
 * Una figura es su tipo, de 1 a 6, más 8 si es negra.
 */
const [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING] = [1, 2, 3, 4, 5, 6] as const;
const TYPES = 'pnbrqk';
const STEPS: readonly (readonly number[])[] = [[], [], [33, 31, 18, 14, -33, -31, -18, -14], [17, 15, -17, -15], [16, 1, -16, -1], [17, 15, -17, -15, 16, 1, -16, -1], [17, 15, -17, -15, 16, 1, -16, -1]];
/** Lo que puede valer una jugada: mate, menos las medias jugadas que falten. */
const MATE = 30_000;
const LIMIT = 31_000;
const DEEPEST = 64;

// Valores de cada figura y de cada casilla, vistos desde las blancas con a8 primero, al principio y al final de la partida.
// Son las tablas PeSTO, de Ronald Friederich, que las publicó para uso libre.
const WORTH = [[0, 82, 337, 365, 477, 1025, 0], [0, 94, 281, 297, 512, 936, 0]] as const;
const TABLES: readonly (readonly (readonly number[])[])[] = [[[],
  [0, 0, 0, 0, 0, 0, 0, 0, 98, 134, 61, 95, 68, 126, 34, -11, -6, 7, 26, 31, 65, 56, 25, -20, -14, 13, 6, 21, 23, 12, 17, -23, -27, -2, -5, 12, 17, 6, 10, -25, -26, -4, -4, -10, 3, 3, 33, -12, -35, -1, -20, -23, -15, 24, 38, -22, 0, 0, 0, 0, 0, 0, 0, 0],
  [-167, -89, -34, -49, 61, -97, -15, -107, -73, -41, 72, 36, 23, 62, 7, -17, -47, 60, 37, 65, 84, 129, 73, 44, -9, 17, 19, 53, 37, 69, 18, 22, -13, 4, 16, 13, 28, 19, 21, -8, -23, -9, 12, 10, 19, 17, 25, -16, -29, -53, -12, -3, -1, 18, -14, -19, -105, -21, -58, -33, -17, -28, -19, -23],
  [-29, 4, -82, -37, -25, -42, 7, -8, -26, 16, -18, -13, 30, 59, 18, -47, -16, 37, 43, 40, 35, 50, 37, -2, -4, 5, 19, 50, 37, 37, 7, -2, -6, 13, 13, 26, 34, 12, 10, 4, 0, 15, 15, 15, 14, 27, 18, 10, 4, 15, 16, 0, 7, 21, 33, 1, -33, -3, -14, -21, -13, -12, -39, -21],
  [32, 42, 32, 51, 63, 9, 31, 43, 27, 32, 58, 62, 80, 67, 26, 44, -5, 19, 26, 36, 17, 45, 61, 16, -24, -11, 7, 26, 24, 35, -8, -20, -36, -26, -12, -1, 9, -7, 6, -23, -45, -25, -16, -17, 3, 0, -5, -33, -44, -16, -20, -9, -1, 11, -6, -71, -19, -13, 1, 17, 16, 7, -37, -26],
  [-28, 0, 29, 12, 59, 44, 43, 45, -24, -39, -5, 1, -16, 57, 28, 54, -13, -17, 7, 8, 29, 56, 47, 57, -27, -27, -16, -16, -1, 17, -2, 1, -9, -26, -9, -10, -2, -4, 3, -3, -14, 2, -11, -2, -5, 2, 14, 5, -35, -8, 11, 2, 8, 15, -3, 1, -1, -18, -9, 10, -15, -25, -31, -50],
  [-65, 23, 16, -15, -56, -34, 2, 13, 29, -1, -20, -7, -8, -4, -38, -29, -9, 24, 2, -16, -20, 6, 22, -22, -17, -20, -12, -27, -30, -25, -14, -36, -49, -1, -27, -39, -46, -44, -33, -51, -14, -14, -22, -46, -44, -30, -15, -27, 1, 7, -8, -64, -43, -16, 9, 8, -15, 36, 12, -54, 8, -28, 24, 14],
], [[],
  [0, 0, 0, 0, 0, 0, 0, 0, 178, 173, 158, 134, 147, 132, 165, 187, 94, 100, 85, 67, 56, 53, 82, 84, 32, 24, 13, 5, -2, 4, 17, 17, 13, 9, -3, -7, -7, -8, 3, -1, 4, 7, -6, 1, 0, -5, -1, -8, 13, 8, 8, 10, 13, 0, 2, -7, 0, 0, 0, 0, 0, 0, 0, 0],
  [-58, -38, -13, -28, -31, -27, -63, -99, -25, -8, -25, -2, -9, -25, -24, -52, -24, -20, 10, 9, -1, -9, -19, -41, -17, 3, 22, 22, 22, 11, 8, -18, -18, -6, 16, 25, 16, 17, 4, -18, -23, -3, -1, 15, 10, -3, -20, -22, -42, -20, -10, -5, -2, -20, -23, -44, -29, -51, -23, -15, -22, -18, -50, -64],
  [-14, -21, -11, -8, -7, -9, -17, -24, -8, -4, 7, -12, -3, -13, -4, -14, 2, -8, 0, -1, -2, 6, 0, 4, -3, 9, 12, 9, 14, 10, 3, 2, -6, 3, 13, 19, 7, 10, -3, -9, -12, -3, 8, 10, 13, 3, -7, -15, -14, -18, -7, -1, 4, -9, -15, -27, -23, -9, -23, -5, -9, -16, -5, -17],
  [13, 10, 18, 15, 12, 12, 8, 5, 11, 13, 13, 11, -3, 3, 8, 3, 7, 7, 7, 5, 4, -3, -5, -3, 4, 3, 13, 1, 2, 1, -1, 2, 3, 5, 8, 4, -5, -6, -8, -11, -4, 0, -5, -1, -7, -12, -8, -16, -6, -6, 0, 2, -9, -9, -11, -3, -9, 2, 3, -1, -5, -13, 4, -20],
  [-9, 22, 22, 27, 27, 19, 10, 20, -17, 20, 32, 41, 58, 25, 30, 0, -20, 6, 9, 49, 47, 35, 19, 9, 3, 22, 24, 45, 57, 40, 57, 36, -18, 28, 19, 47, 31, 34, 39, 23, -16, -27, 15, 6, 9, 17, 10, 5, -22, -23, -30, -16, -16, -23, -36, -32, -33, -28, -22, -43, -5, -32, -20, -41],
  [-74, -35, -18, -18, -11, 15, 4, -17, -12, 17, 14, 17, 17, 38, 23, 11, 10, 17, 23, 15, 20, 45, 44, 13, -8, 22, 24, 27, 26, 33, 26, 3, -18, -4, 21, 24, 27, 23, 9, -11, -19, -3, 11, 21, 23, 16, 7, -9, -27, -11, 4, 13, 14, 4, -5, -17, -53, -34, -21, -11, -28, -14, -24, -43],
]];
/** Cuánto acerca al final cada figura que queda: 24 al empezar, 0 sin figuras. */
const WEIGHT = [0, 0, 1, 1, 2, 4, 0];
/** Peón pasado, según las filas que ha avanzado, al principio y al final. */
const PASSED = [[0, 0, 4, 8, 20, 45, 80, 0], [0, 10, 15, 30, 55, 95, 150, 0]] as const;
/** Lo que suma al ataque cada figura que apunta junto al rey, y lo que vale el total. */
const THREAT = [0, 0, 2, 2, 3, 5, 0];
const DANGER = Array.from({ length: 64 }, (_, i) => Math.min(450, Math.round(i * i * 0.9)));

const MIDDLE = new Int16Array(16 * 128);
const END = new Int16Array(16 * 128);
for (let type = 1; type <= 6; type++) for (let square = 0; square < 128; square++) {
  if (square & 0x88) continue;
  const [file, rank] = [square & 7, square >> 4];
  for (const [phase, into] of [MIDDLE, END].entries()) {
    into[(type << 7) + square] = WORTH[phase]![type]! + TABLES[phase]![type]![(7 - rank) * 8 + file]!;
    into[((type | 8) << 7) + square] = -(WORTH[phase]![type]! + TABLES[phase]![type]![rank * 8 + file]!);
  }
}

/** Si dos casillas se tocan, según su diferencia más 128. */
const NEAR = new Uint8Array(256);
for (const step of [0, ...STEPS[KING]!]) NEAR[step + 128] = 1;
/** Pasos de rey entre dos casillas. */
const gap = (a: number, b: number): number => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 4) - (b >> 4)));

// Una huella de 64 bits en dos mitades, para reconocer posiciones.
let seed = 0x2545f491;
const noise = (): number => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed | 0;
};
const PRINT_A = Int32Array.from({ length: 16 * 128 }, noise);
const PRINT_B = Int32Array.from({ length: 16 * 128 }, noise);
const EXTRA_A = Int32Array.from({ length: 160 }, noise);
const EXTRA_B = Int32Array.from({ length: 160 }, noise);
const TURN = 159;

/** Qué enroques quedan si algo se mueve desde una casilla o hasta ella. */
const RIGHTS = new Uint8Array(128).fill(15);
for (const [square, lost] of [[0, 2], [4, 3], [7, 1], [112, 8], [116, 12], [119, 4]] as const) RIGHTS[square] = 15 & ~lost;

// Una jugada es un número: origen, destino, coronación y si es captura al paso, doble paso o enroque.
const PASSANT = 1 << 18;
const DOUBLE = 1 << 19;
const CASTLE = 1 << 20;
const from = (move: number): number => move & 127;
const to = (move: number): number => (move >> 7) & 127;
const crowned = (move: number): number => (move >> 14) & 15;
const named = (square: number): string => 'abcdefgh'[square & 7]! + String((square >> 4) + 1);
export const nameOf = (move: number): string => named(from(move)) + named(to(move)) + (crowned(move) ? TYPES[crowned(move) - 1]! : '');

const TABLE_BITS = 19;
const EXACT = 1;
const LOWER = 2;
const UPPER = 3;

export interface Found { readonly depth: number; readonly score: number; readonly line: readonly number[] }

export class OwnEngine {
  readonly #board = new Uint8Array(128);
  readonly #kings = new Uint8Array(2);
  /** Las últimas posiciones valoradas: la misma se mira muchas veces. */
  readonly #weighed = new Int32Array(1 << 16);
  readonly #weights = new Int16Array(1 << 16);
  readonly #spots = new Uint8Array(64);
  readonly #pawns = new Uint8Array(20);
  readonly #rear = new Int8Array(20);
  #black = 0;
  #castling = 0;
  #passant = -1;
  #clock = 0;
  #a = 0;
  #b = 0;
  #middle = 0;
  #end = 0;
  #phase = 0;
  /** Lo que hace falta para deshacer, y las huellas para ver si una posición se repite. */
  readonly #past = new Int32Array(4096 * 9);
  #ply = 0;
  readonly #lists = Array.from({ length: DEEPEST + 40 }, () => new Int32Array(256));
  readonly #orders = Array.from({ length: DEEPEST + 40 }, () => new Int32Array(256));
  readonly #killers = new Int32Array((DEEPEST + 40) * 2);
  readonly #history = new Int32Array(16 * 128);
  readonly #keys = new Int32Array(1 << TABLE_BITS);
  readonly #moves = new Int32Array(1 << TABLE_BITS);
  readonly #scores = new Int16Array(1 << TABLE_BITS);
  readonly #depths = new Int8Array(1 << TABLE_BITS);
  readonly #kinds = new Uint8Array(1 << TABLE_BITS);
  readonly #lines = Array.from({ length: DEEPEST + 40 }, () => new Int32Array(DEEPEST + 40));
  readonly #lengths = new Int32Array(DEEPEST + 40);
  #deadline = Infinity;
  #stopped = false;
  /** Jugadas de la raíz que ya tienen su línea. */
  #skip: readonly number[] = [];
  nodes = 0;

  load({ board, turn, castling, enPassant, halfmoveClock }: Position): void {
    this.#board.fill(0);
    this.#a = this.#b = this.#middle = this.#end = this.#phase = this.#ply = 0;
    board.forEach((piece, square) => { if (piece) this.#put((square >> 3) * 16 + (square & 7), TYPES.indexOf(piece.type) + 1 + (piece.color === 'b' ? 8 : 0)); });
    this.#black = turn === 'b' ? 8 : 0;
    this.#castling = Number(castling.whiteKing) | Number(castling.whiteQueen) << 1 | Number(castling.blackKing) << 2 | Number(castling.blackQueen) << 3;
    this.#passant = enPassant === null ? -1 : (enPassant >> 3) * 16 + (enPassant & 7);
    this.#clock = halfmoveClock;
    if (this.#black) this.#turnPrint();
    this.#statePrint();
  }

  #put(square: number, piece: number): void {
    this.#board[square] = piece;
    const at = (piece << 7) + square;
    this.#a ^= PRINT_A[at]!;
    this.#b ^= PRINT_B[at]!;
    this.#middle += MIDDLE[at]!;
    this.#end += END[at]!;
    this.#phase += WEIGHT[piece & 7]!;
    if ((piece & 7) === KING) this.#kings[piece >> 3] = square;
  }

  #take(square: number): void {
    const piece = this.#board[square]!;
    this.#board[square] = 0;
    const at = (piece << 7) + square;
    this.#a ^= PRINT_A[at]!;
    this.#b ^= PRINT_B[at]!;
    this.#middle -= MIDDLE[at]!;
    this.#end -= END[at]!;
    this.#phase -= WEIGHT[piece & 7]!;
  }

  #turnPrint(): void {
    this.#a ^= EXTRA_A[TURN]!;
    this.#b ^= EXTRA_B[TURN]!;
  }

  /** Los enroques y la captura al paso también distinguen posiciones. */
  #statePrint(): void {
    this.#a ^= EXTRA_A[this.#castling]!;
    this.#b ^= EXTRA_B[this.#castling]!;
    if (this.#passant >= 0) {
      this.#a ^= EXTRA_A[16 + this.#passant]!;
      this.#b ^= EXTRA_B[16 + this.#passant]!;
    }
  }

  attacked(square: number, by: number): boolean {
    const board = this.#board;
    const pawn = by ? 16 : -16;
    if (!((square + pawn - 1) & 0x88) && board[square + pawn - 1] === (PAWN | by)) return true;
    if (!((square + pawn + 1) & 0x88) && board[square + pawn + 1] === (PAWN | by)) return true;
    const jumps = STEPS[KNIGHT]!;
    for (let i = 0; i < 8; i++) if (!((square + jumps[i]!) & 0x88) && board[square + jumps[i]!] === (KNIGHT | by)) return true;
    const steps = STEPS[QUEEN]!;
    for (let i = 0; i < 8; i++) {
      const step = steps[i]!;
      let at = square + step;
      if (at & 0x88) continue;
      if (board[at] === (KING | by)) return true;
      while (!(at & 0x88)) {
        const piece = board[at]!;
        if (piece) {
          if (piece === (QUEEN | by) || piece === ((i < 4 ? BISHOP : ROOK) | by)) return true;
          break;
        }
        at += step;
      }
    }
    return false;
  }

  get checked(): boolean {
    return this.attacked(this.#kings[this.#black >> 3]!, this.#black ^ 8);
  }

  /** Escribe las jugadas en `list` y devuelve cuántas son. Alguna puede dejar al rey en jaque: se descarta al hacerla. */
  #generate(list: Int32Array, noisy: boolean): number {
    const board = this.#board;
    const black = this.#black;
    let count = 0;
    const ahead = black ? -16 : 16;
    const home = black ? 6 : 1;
    const last = black ? 0 : 7;
    const crowns = [QUEEN, KNIGHT, ROOK, BISHOP];
    for (let square = 0; square < 120; square++) {
      if (square & 0x88) {
        square += 7;
        continue;
      }
      const piece = board[square]!;
      if (!piece || (piece & 8) !== black) continue;
      const type = piece & 7;
      if (type === PAWN) {
        const front = square + ahead;
        const crowning = front >> 4 === last;
        if (!board[front] && (!noisy || crowning)) {
          if (crowning) for (let i = 0; i < 4; i++) list[count++] = square | front << 7 | crowns[i]! << 14;
          else list[count++] = square | front << 7;
          if (!noisy && square >> 4 === home && !board[front + ahead]) list[count++] = square | front + ahead << 7 | DOUBLE;
        }
        for (let target = front - 1; target <= front + 1; target += 2) {
          if (target & 0x88) continue;
          const other = board[target]!;
          if (other ? (other & 8) === black : target !== this.#passant) continue;
          if (crowning) for (let i = 0; i < 4; i++) list[count++] = square | target << 7 | crowns[i]! << 14;
          else list[count++] = square | target << 7 | (other ? 0 : PASSANT);
        }
        continue;
      }
      const steps = STEPS[type]!;
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i]!;
        let target = square + step;
        while (!(target & 0x88)) {
          const other = board[target]!;
          if (other) {
            if ((other & 8) !== black) list[count++] = square | target << 7;
            break;
          }
          if (!noisy) list[count++] = square | target << 7;
          if (type === KNIGHT || type === KING) break;
          target += step;
        }
      }
      if (type === KING && !noisy) {
        const rights = black ? this.#castling >> 2 : this.#castling;
        const enemy = black ^ 8;
        if (rights & 1 && !board[square + 1] && !board[square + 2] && !this.attacked(square, enemy) && !this.attacked(square + 1, enemy)) list[count++] = square | square + 2 << 7 | CASTLE;
        if (rights & 2 && !board[square - 1] && !board[square - 2] && !board[square - 3] && !this.attacked(square, enemy) && !this.attacked(square - 1, enemy)) list[count++] = square | square - 2 << 7 | CASTLE;
      }
    }
    return count;
  }

  /** Hace una jugada. Si deja al propio rey en jaque, la deshace y devuelve false. */
  play(move: number): boolean {
    const source = from(move);
    const target = to(move);
    const crown = crowned(move);
    const piece = this.#board[source]!;
    const grave = move & PASSANT ? target + (this.#black ? 16 : -16) : target;
    const victim = this.#board[grave]!;
    this.#save(move, victim);
    this.#statePrint();
    if (victim) this.#take(grave);
    this.#take(source);
    this.#put(target, crown ? crown | this.#black : piece);
    if (move & CASTLE) {
      const beside = target > source ? target - 1 : target + 1;
      this.#take(target > source ? target + 1 : target - 2);
      this.#put(beside, ROOK | this.#black);
    }
    this.#castling &= RIGHTS[source]! & RIGHTS[target]!;
    this.#passant = -1;
    // Solo cuenta si de verdad se puede capturar: si no, la misma posición parecería otra.
    if (move & DOUBLE) for (let side = target - 1; side <= target + 1; side += 2) if (!(side & 0x88) && this.#board[side] === (PAWN | (this.#black ^ 8))) this.#passant = (source + target) >> 1;
    this.#clock = victim || (piece & 7) === PAWN ? 0 : this.#clock + 1;
    this.#statePrint();
    this.#turnPrint();
    this.#black ^= 8;
    if (this.attacked(this.#kings[(this.#black ^ 8) >> 3]!, this.#black)) {
      this.undo();
      return false;
    }
    return true;
  }

  #save(move: number, victim: number): void {
    const past = this.#past;
    const at = this.#ply++ * 9;
    past[at] = move;
    past[at + 1] = victim;
    past[at + 2] = this.#castling;
    past[at + 3] = this.#passant;
    past[at + 4] = this.#clock;
    past[at + 5] = this.#a;
    past[at + 6] = this.#b;
  }

  undo(): void {
    const past = this.#past;
    const at = --this.#ply * 9;
    const move = past[at]!;
    this.#black ^= 8;
    if (move) {
      const source = from(move);
      const target = to(move);
      const piece = this.#board[target]!;
      this.#take(target);
      this.#put(source, crowned(move) ? PAWN | this.#black : piece);
      const victim = past[at + 1]!;
      if (victim) this.#put(move & PASSANT ? target + (this.#black ? 16 : -16) : target, victim);
      if (move & CASTLE) {
        this.#take(target > source ? target - 1 : target + 1);
        this.#put(target > source ? target + 1 : target - 2, ROOK | this.#black);
      }
    }
    this.#castling = past[at + 2]!;
    this.#passant = past[at + 3]!;
    this.#clock = past[at + 4]!;
    this.#a = past[at + 5]!;
    this.#b = past[at + 6]!;
  }

  /** Pasar el turno. Si aun así se está bien, la posición es tan buena que no hace falta mirar más. */
  #pass(): void {
    this.#save(0, 0);
    this.#statePrint();
    this.#passant = -1;
    this.#statePrint();
    this.#turnPrint();
    this.#black ^= 8;
  }

  #repeated(): boolean {
    for (let back = 2; back <= this.#clock && back <= this.#ply; back += 2) {
      const at = (this.#ply - back) * 9;
      if (this.#past[at + 5] === this.#a && this.#past[at + 6] === this.#b) return true;
    }
    return false;
  }

  legal(): number[] {
    const list = new Int32Array(256);
    const count = this.#generate(list, false);
    return [...list.subarray(0, count)].filter((move) => {
      const fine = this.play(move);
      if (fine) this.undo();
      return fine;
    });
  }

  /** Cuánto vale la posición para quien mueve, en centésimas de peón. */
  #evaluate(): number {
    const slot = this.#a & 0xffff;
    if (this.#weighed[slot] === this.#b) return this.#weights[slot]!;
    this.#weighed[slot] = this.#b;
    return this.#weights[slot] = this.#weigh();
  }

  #weigh(): number {
    const board = this.#board;
    const spots = this.#spots;
    const pawns = this.#pawns.fill(0);
    const rear = this.#rear;
    // El peón más atrasado de cada color en cada columna, con una columna vacía a cada lado.
    rear.fill(9, 0, 10);
    rear.fill(-1, 10);
    let middle = this.#middle;
    let end = this.#end;
    let count = 0;
    for (let square = 0; square < 120; square++) {
      if (square & 0x88) {
        square += 7;
        continue;
      }
      const piece = board[square]!;
      if (!piece) continue;
      spots[count++] = square;
      if ((piece & 7) !== PAWN) continue;
      const at = (piece >> 3) * 10 + (square & 7) + 1;
      const rank = square >> 4;
      pawns[at]!++;
      if (piece & 8 ? rank > rear[at]! : rank < rear[at]!) rear[at] = rank;
    }
    let bishops = 0;
    let [threatsWhite, threatsBlack, huntersWhite, huntersBlack] = [0, 0, 0, 0];
    for (let i = 0; i < count; i++) {
      const square = spots[i]!;
      const piece = board[square]!;
      const type = piece & 7;
      const side = piece >> 3;
      const sign = side ? -1 : 1;
      const rank = square >> 4;
      const own = side * 10 + (square & 7) + 1;
      const other = (side ^ 1) * 10 + (square & 7) + 1;
      const target = this.#kings[side ^ 1]!;
      if (type === PAWN) {
        if (pawns[own]! > 1) { middle -= sign * 5; end -= sign * 12; }
        if (!pawns[own - 1] && !pawns[own + 1]) { middle -= sign * 12; end -= sign * 10; }
        // Sin peones contrarios por delante en su columna ni en las de al lado: el más atrasado del rival es el que lo pararía.
        const free = side ? rank <= rear[other]! && rank <= rear[other - 1]! && rank <= rear[other + 1]! : rank >= rear[other]! && rank >= rear[other - 1]! && rank >= rear[other + 1]!;
        if (free) {
          const gone = side ? 7 - rank : rank;
          const front = square + (side ? -16 : 16);
          middle += sign * PASSED[0][gone]!;
          end += sign * (board[front] ? PASSED[1][gone]! >> 1 : PASSED[1][gone]!);
          // En los finales manda qué rey está más cerca.
          end += sign * (gap(target, front) - gap(this.#kings[side]!, front)) * gone * 2;
        }
        continue;
      }
      if (type === KING) {
        // Los peones que lo tapan, y las columnas abiertas a su alrededor.
        const file = square & 7;
        for (let near = Math.max(0, file - 1) - file; near <= Math.min(7, file + 1) - file; near++) {
          const away = side ? rank - rear[own + near]! : rear[own + near]! - rank;
          if (!pawns[own + near]) middle -= sign * (pawns[other + near] ? 22 : 32);
          else if (away >= 1 && away <= 2) middle += sign * (away === 1 ? 14 : 7);
        }
        continue;
      }
      let moves = 0;
      let hits = 0;
      const steps = STEPS[type]!;
      for (let n = 0; n < steps.length; n++) {
        const step = steps[n]!;
        let at = square + step;
        while (!(at & 0x88)) {
          if (NEAR[target - at + 128]) hits++;
          const met = board[at]!;
          if (!met || (met ^ piece) & 8) moves++;
          if (met || type === KNIGHT) break;
          at += step;
        }
      }
      if (type === BISHOP) bishops += side ? 16 : 1;
      const reach = type === KNIGHT ? (moves - 4) * 4 : type === BISHOP ? (moves - 6) * 4 : type === ROOK ? (moves - 7) * 2 : moves - 13;
      middle += sign * reach;
      end += sign * (type === ROOK ? reach * 2 : reach);
      if (type === ROOK && !pawns[own]) { middle += sign * (pawns[other] ? 12 : 25); end += sign * 8; }
      if (!hits) continue;
      if (side) { huntersBlack++; threatsBlack += THREAT[type]! + hits; } else { huntersWhite++; threatsWhite += THREAT[type]! + hits; }
    }
    if ((bishops & 15) > 1) { middle += 25; end += 45; }
    if (bishops >> 4 > 1) { middle -= 25; end -= 45; }
    // Una figura sola no ataca a nadie.
    if (huntersWhite > 1) middle += DANGER[Math.min(63, threatsWhite)]!;
    if (huntersBlack > 1) middle -= DANGER[Math.min(63, threatsBlack)]!;
    const phase = Math.min(24, this.#phase);
    let score = (middle * phase + end * (24 - phase)) / 24;
    // Sin peones, una figura menor de ventaja no gana.
    if (Math.abs(end) < 500) {
      let left = 0;
      for (let file = 1; file <= 8; file++) left += pawns[(score > 0 ? 0 : 10) + file]!;
      if (left === 0) score /= 4;
    }
    return (this.#black ? -score : score) + 10 | 0;
  }

  /** Ordena por turnos: pone en `at` la jugada más prometedora de las que quedan. */
  #pick(list: Int32Array, order: Int32Array, at: number, count: number): number {
    let best = at;
    for (let i = at + 1; i < count; i++) if (order[i]! > order[best]!) best = i;
    const move = list[best]!;
    list[best] = list[at]!;
    list[at] = move;
    order[best] = order[at]!;
    return move;
  }

  /** Sigue solo las capturas, hasta que la posición está tranquila. */
  #settle(alpha: number, beta: number, depth: number): number {
    this.#tick();
    const evading = this.checked;
    let best = -MATE + depth;
    if (!evading) {
      best = this.#evaluate();
      if (best >= beta || depth >= DEEPEST + 38) return best;
      if (best > alpha) alpha = best;
    } else if (depth >= DEEPEST + 38) return this.#evaluate();
    const floor = best;
    const list = this.#lists[depth]!;
    const order = this.#orders[depth]!;
    const count = this.#generate(list, !evading);
    for (let i = 0; i < count; i++) {
      const move = list[i]!;
      order[i] = (this.#board[to(move)]! & 7) * 16 - (this.#board[from(move)]! & 7) + (crowned(move) === QUEEN ? 100 : 0);
    }
    for (let i = 0; i < count; i++) {
      const move = this.#pick(list, order, i, count);
      if (!evading) {
        const victim = this.#board[to(move)]! & 7;
        const piece = this.#board[from(move)]! & 7;
        if (crowned(move) && crowned(move) !== QUEEN) continue;
        // Ni ganándolo todo se llega a lo que ya hay.
        if (!crowned(move) && floor + WORTH[1][victim || PAWN]! + 150 < alpha) continue;
        // Cambiar algo por un peón o una figura defendidos por un peón suele perder material.
        if (WORTH[1][piece]! > WORTH[1][victim || PAWN]! + 50 && piece !== KING && this.#guardedByPawn(to(move))) continue;
      }
      if (!this.play(move)) continue;
      const score = -this.#settle(-beta, -alpha, depth + 1);
      this.undo();
      if (this.#stopped) return 0;
      if (score > best) {
        best = score;
        if (score > alpha) alpha = score;
        if (score >= beta) break;
      }
    }
    return best;
  }

  #guardedByPawn(square: number): boolean {
    const enemy = this.#black ^ 8;
    const row = square + (enemy ? 16 : -16);
    return (!((row - 1) & 0x88) && this.#board[row - 1] === (PAWN | enemy)) || (!((row + 1) & 0x88) && this.#board[row + 1] === (PAWN | enemy));
  }

  #tick(): void {
    if ((++this.nodes & 1023) === 0 && performance.now() > this.#deadline) this.#stopped = true;
  }

  #search(alpha: number, beta: number, left: number, depth: number, canPass: boolean): number {
    this.#lengths[depth] = 0;
    if (depth > 0 && (this.#clock >= 100 || this.#repeated())) return 0;
    const evading = this.checked;
    if (evading) left++;
    if (left <= 0 || depth >= DEEPEST) return this.#settle(alpha, beta, depth);
    this.#tick();
    if (this.#stopped) return 0;
    const wide = beta - alpha > 1;
    // Ni el mate más rápido mejora lo que ya hay.
    if (depth > 0) {
      alpha = Math.max(alpha, -MATE + depth);
      beta = Math.min(beta, MATE - depth - 1);
      if (alpha >= beta) return alpha;
    }

    const slot = this.#a & (1 << TABLE_BITS) - 1;
    let known = 0;
    if (this.#keys[slot] === this.#b && this.#kinds[slot]) {
      known = this.#moves[slot]!;
      if (depth > 0 && !wide && this.#depths[slot]! >= left) {
        let score = this.#scores[slot]!;
        if (score > MATE - 200) score -= depth;
        else if (score < -MATE + 200) score += depth;
        const kind = this.#kinds[slot];
        if (kind === EXACT || (kind === LOWER && score >= beta) || (kind === UPPER && score <= alpha)) return score;
      }
    }

    const still = evading ? 0 : this.#evaluate();
    if (!wide && !evading && Math.abs(beta) < MATE - 200) {
      if (left <= 4 && still - 90 * left >= beta) return still;
      // Solo con figuras: con peones, tener que mover puede ser lo que pierde.
      if (canPass && left >= 3 && still >= beta && this.#hasPieces()) {
        this.#pass();
        const score = -this.#search(-beta, -beta + 1, left - 3 - (left >> 2), depth + 1, false);
        this.undo();
        if (this.#stopped) return 0;
        if (score >= beta) return score > MATE - 200 ? beta : score;
      }
    }

    const list = this.#lists[depth]!;
    const order = this.#orders[depth]!;
    const count = this.#generate(list, false);
    for (let i = 0; i < count; i++) {
      const move = list[i]!;
      const victim = move & PASSANT ? PAWN : this.#board[to(move)]! & 7;
      const piece = this.#board[from(move)]!;
      order[i] = move === known ? 1 << 30
        : victim || crowned(move) ? (1 << 24) + victim * 16 - (piece & 7) + crowned(move) * 20 - (victim && WORTH[1][piece & 7]! > WORTH[1][victim]! + 50 && this.#guardedByPawn(to(move)) ? 1 << 25 : 0)
          : move === this.#killers[depth * 2] ? (1 << 23) + 1 : move === this.#killers[depth * 2 + 1] ? 1 << 23 : this.#history[(piece << 7) + to(move)]!;
    }

    const original = alpha;
    let best = -LIMIT;
    let chosen = 0;
    let tried = 0;
    for (let i = 0; i < count; i++) {
      const move = this.#pick(list, order, i, count);
      if (depth === 0 && this.#skip.includes(move)) continue;
      const calm = !this.#board[to(move)] && !crowned(move) && !(move & PASSANT);
      if (!this.play(move)) continue;
      tried++;
      const checks = this.checked;
      // Cerca del final de la búsqueda, una jugada tranquila no remonta una posición muy mala.
      if (tried > 1 && calm && !checks && !evading && !wide && best > -MATE + 200 && ((left <= 3 && still + 120 * left <= alpha) || (left <= 4 && tried > 6 + left * left * 2))) {
        this.undo();
        continue;
      }
      let score: number;
      if (tried === 1) score = -this.#search(-beta, -alpha, left - 1, depth + 1, true);
      else {
        // Las que se esperan peores se miran menos, y si sorprenden se repiten.
        const cut = left >= 3 && tried > 3 && calm && !checks && !evading ? 1 + Number(tried > 8) + Number(left > 6 && tried > 16) - Number(wide && tried <= 8) : 0;
        score = -this.#search(-alpha - 1, -alpha, left - 1 - cut, depth + 1, true);
        if (score > alpha && cut > 0) score = -this.#search(-alpha - 1, -alpha, left - 1, depth + 1, true);
        if (score > alpha && score < beta) score = -this.#search(-beta, -alpha, left - 1, depth + 1, true);
      }
      this.undo();
      if (this.#stopped) return 0;
      if (score <= best) continue;
      best = score;
      chosen = move;
      if (score <= alpha) continue;
      alpha = score;
      const length = this.#lengths[depth + 1]!;
      this.#lines[depth]![0] = move;
      this.#lines[depth]!.set(this.#lines[depth + 1]!.subarray(0, length), 1);
      this.#lengths[depth] = length + 1;
      if (score < beta) continue;
      if (calm) {
        if (this.#killers[depth * 2] !== move) {
          this.#killers[depth * 2 + 1] = this.#killers[depth * 2]!;
          this.#killers[depth * 2] = move;
        }
        const at = (this.#board[from(move)]! << 7) + to(move);
        this.#history[at] = Math.min(1 << 22, this.#history[at]! + left * left);
      }
      break;
    }
    if (tried === 0) return depth === 0 && this.#skip.length > 0 ? -LIMIT : evading ? -MATE + depth : 0;
    // Con jugadas descartadas en la raíz, lo que sale no vale para la posición entera.
    if (depth > 0 || this.#skip.length === 0) {
      this.#keys[slot] = this.#b;
      this.#moves[slot] = chosen;
      this.#scores[slot] = best > MATE - 200 ? best + depth : best < -MATE + 200 ? best - depth : best;
      this.#depths[slot] = left;
      this.#kinds[slot] = best >= beta ? LOWER : best > original ? EXACT : UPPER;
    }
    return best;
  }

  #hasPieces(): boolean {
    for (let square = 0; square < 120; square++) {
      const piece = this.#board[square]!;
      if (!(square & 0x88) && piece && (piece & 8) === this.#black && (piece & 7) !== PAWN && (piece & 7) !== KING) return true;
    }
    return false;
  }

  /** Busca cada vez más hondo y va dando las mejores líneas de cada vuelta completa. */
  * think(depth: number, milliseconds: number, lines: number): Generator<Found[]> {
    const start = performance.now();
    this.nodes = 0;
    this.#stopped = false;
    this.#killers.fill(0);
    this.#history.fill(0);
    const wanted = Math.min(lines, this.legal().length);
    for (let round = 1; round <= Math.min(depth, DEEPEST - 1) && wanted > 0; round++) {
      // La primera vuelta siempre se termina: hace falta alguna respuesta.
      this.#deadline = round === 1 ? Infinity : start + milliseconds;
      const found: Found[] = [];
      while (found.length < wanted) {
        this.#skip = found.map(({ line }) => line[0]!);
        const score = this.#search(-LIMIT, LIMIT, round, 0, false);
        if (this.#stopped) return;
        found.push({ depth: round, score, line: [...this.#lines[0]!.subarray(0, this.#lengths[0])] });
      }
      yield found.sort((a, b) => b.score - a.score);
      const spent = performance.now() - start;
      // Una vuelta más tarda varias veces lo que la anterior: si no va a caber, se para.
      if (spent > milliseconds * 0.6 || Math.abs(found[0]!.score) > MATE - round) return;
    }
  }
}

/** «cp 35» o «mate 3», como lo escribe un motor UCI. */
export const scoreText = (score: number): string =>
  (Math.abs(score) < MATE - 200 ? `cp ${score}` : `mate ${score > 0 ? Math.ceil((MATE - score) / 2) : -Math.floor((MATE + score) / 2)}`);
