/** Qué posiciones de Lichess sirven para cada lección del curso. Las usa tools/course.ts. */
import { isAttacked, isCapture, isInCheck, legalMoves, opposite } from '../src/rules/index.ts';
import type { Color, Move, PieceType, Position, Square } from '../src/rules/index.ts';

/** Las posiciones desde que le toca a quien resuelve, y sus jugadas y las del rival. */
export interface Line { readonly at: readonly Position[]; readonly moves: readonly Move[] }
export interface Rule {
  /** Le vale cualquiera de estas etiquetas de Lichess. */
  readonly theme: string | readonly string[];
  readonly without?: readonly string[];
  /** Dificultad de la primera y de la última. */
  readonly from: number;
  readonly to: number;
  /** Se empieza con estas jugadas propias ya hechas: Lichess no tiene problemas en los que ya se va ganando. */
  readonly skip?: number;
  /** Cuántas jugadas propias quedan. */
  readonly own: readonly number[];
  readonly fits?: (line: Line) => boolean;
}

const VALUE: Readonly<Record<PieceType, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const typeAt = (position: Position, square: Square): PieceType | undefined => position.board[square]?.type;
const without = (position: Position, square: Square): Position => ({ ...position, board: position.board.map((piece, at) => (at === square ? null : piece)) });
const slider = (type: PieceType | undefined): boolean => type === 'b' || type === 'r' || type === 'q';

/** Desde dónde ataca una casilla cada figura de un color. */
function attackers(position: Position, square: Square, by: Color): Square[] {
  return [...position.board.keys()].filter((from) => {
    if (from === square || position.board[from]?.color !== by) return false;
    // Las demás del mismo color se cambian de bando: siguen tapando, pero no cuentan.
    const board = position.board.map((piece, at) => (piece && piece.color === by && at !== from ? { ...piece, color: opposite(by) } : piece));
    return isAttacked({ ...position, board }, square, by);
  });
}
/** Las figuras de un color que no pueden moverse sin dejar a la vista su rey o, si se pide, su dama. */
function pinned(position: Position, color: Color, to: 'k' | 'q' = 'k'): Square[] {
  const behind = position.board.findIndex((piece) => piece?.type === to && piece.color === color);
  if (behind < 0) return [];
  const before = attackers(position, behind, opposite(color)).length;
  return [...position.board.keys()].filter((at) => {
    const piece = position.board[at];
    if (!piece || piece.color !== color || at === behind) return false;
    const after = attackers(without(position, at), behind, opposite(color));
    return after.length > before && after.some((from) => slider(typeAt(position, from)) && (to === 'k' || typeAt(position, from) !== 'q'));
  });
}
const enemyOf = ({ at }: Line): Color => opposite(at[0]!.turn);
/** Lo que ataca la figura recién movida y vale la pena: el rey, algo de más valor o algo sin defensa. */
function prey({ at, moves }: Line): Square[] {
  const [after, { to }] = [at[1]!, moves[0]!];
  const color = at[0]!.turn;
  const mine = VALUE[typeAt(after, to)!];
  return [...after.board.keys()].filter((square) => {
    const piece = after.board[square];
    return piece && piece.color !== color && piece.type !== 'p' && attackers(after, square, color).includes(to)
      && (VALUE[piece.type] > mine || attackers(after, square, piece.color).length === 0);
  });
}
const forks = (...types: PieceType[]) => (line: Line): boolean =>
  types.includes(typeAt(line.at[0]!, line.moves[0]!.from)!) && !line.moves[0]!.promotion && prey(line).length >= 2
  && line.moves[2]!.from === line.moves[0]!.to && isCapture(line.at[2]!, line.moves[2]!) && typeAt(line.at[2]!, line.moves[2]!.to) !== 'p';
const quietSlider = ({ at, moves }: Line): boolean => slider(typeAt(at[0]!, moves[0]!.from)) && moves[2]!.from === moves[0]!.to && isCapture(at[2]!, moves[2]!);


const fileOf = (square: Square): number => square % 8;
/** De 1 a 8, contando desde el lado de ese color. */
const rankOf = (square: Square, color: Color): number => (color === 'w' ? Math.floor(square / 8) + 1 : 8 - Math.floor(square / 8));
const near = (a: Square, b: Square): number => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(Math.floor(a / 8) - Math.floor(b / 8)));
const find = (position: Position, color: Color, ...types: PieceType[]): Square[] =>
  [...position.board.keys()].filter((at) => { const piece = position.board[at]; return piece?.color === color && types.includes(piece.type); });
const kingOf = (position: Position, color: Color): Square => find(position, color, 'k')[0]!;
const material = (position: Position, color: Color): number =>
  find(position, color, 'p', 'n', 'b', 'r', 'q').reduce((sum, at) => sum + VALUE[typeAt(position, at)!], 0);

const me = ({ at }: Line): Color => at[0]!.turn;
const mover = ({ at, moves }: Line): PieceType => typeAt(at[0]!, moves[0]!.from)!;
const takes = ({ at, moves }: Line, ply = 0): boolean => isCapture(at[ply]!, moves[ply]!);
const checks = ({ at }: Line, ply = 0): boolean => isInCheck(at[ply + 1]!);
const quiet = (line: Line): boolean => !takes(line) && !checks(line);
/** Quién mueve en la última jugada, y con qué. */
const finisher = ({ at, moves }: Line): PieceType => typeAt(at[moves.length - 1]!, moves.at(-1)!.from)!;
const by = (...types: PieceType[]) => (line: Line): boolean => types.includes(mover(line));
/** Entrega material: el rival captura en la casilla a la que se fue y vale más que lo que se había capturado. */
const gives = ({ at, moves }: Line): boolean =>
  moves[1]?.to === moves[0]!.to && VALUE[typeAt(at[1]!, moves[0]!.to)!] > (at[0]!.board[moves[0]!.to] ? VALUE[typeAt(at[0]!, moves[0]!.to)!] : 0) + 1;

const wing = (square: Square): 'q' | 'c' | 'k' => (fileOf(square) <= 2 ? 'q' : fileOf(square) >= 5 ? 'k' : 'c');
/** El rey está en la primera o la segunda fila y en un flanco, como después de enrocar. */
const castled = (position: Position, color: Color): 'q' | 'k' | null => {
  const at = kingOf(position, color);
  const side = wing(at);
  return rankOf(at, color) <= 2 && side !== 'c' ? side : null;
};
const openFile = (position: Position, file: number): boolean => ![...find(position, 'w', 'p'), ...find(position, 'b', 'p')].some((at) => fileOf(at) === file);

const isPassed = (position: Position, at: Square): boolean => {
  const color = position.board[at]!.color;
  return !find(position, opposite(color), 'p').some((other) => Math.abs(fileOf(other) - fileOf(at)) <= 1 && rankOf(other, color) > rankOf(at, color));
};
const isDoubled = (position: Position, at: Square): boolean => find(position, position.board[at]!.color, 'p').some((other) => other !== at && fileOf(other) === fileOf(at));
const isIsolated = (position: Position, at: Square): boolean => !find(position, position.board[at]!.color, 'p').some((other) => Math.abs(fileOf(other) - fileOf(at)) === 1);
/** Sus vecinos ya han pasado de largo, y la casilla de delante la vigila un peón contrario. */
const isBackward = (position: Position, at: Square): boolean => {
  const color = position.board[at]!.color;
  const beside = find(position, color, 'p').filter((other) => Math.abs(fileOf(other) - fileOf(at)) === 1);
  const front = at + (color === 'w' ? 8 : -8);
  return beside.length > 0 && beside.every((other) => rankOf(other, color) > rankOf(at, color)) && position.board[front]?.type !== 'p'
    && attackers(position, front, opposite(color)).some((from) => typeAt(position, from) === 'p');
};
/** El peón de atrás de una cadena: defiende a otro y a él no lo defiende ninguno. */
const isBase = (position: Position, at: Square): boolean => {
  const color = position.board[at]!.color;
  const step = color === 'w' ? 8 : -8;
  const pawn = (square: Square, from: Square): boolean => Math.abs(fileOf(square) - fileOf(from)) === 1 && position.board[square]?.type === 'p' && position.board[square]?.color === color;
  return [at + step - 1, at + step + 1].some((square) => pawn(square, at)) && ![at - step - 1, at - step + 1].some((square) => pawn(square, at));
};
/** Lo que se captura en algún momento es un peón con ese defecto, y ya lo tenía al empezar. */
const wins = (weak: (position: Position, at: Square) => boolean) => ({ at, moves }: Line): boolean => {
  const start = at[0]!;
  return moves.some((move, ply) => ply % 2 === 0 && start.board[move.to]?.type === 'p' && start.board[move.to]?.color !== start.turn && isCapture(at[ply]!, move) && weak(start, move.to));
};
/** Una casilla que ningún peón contrario puede ya vigilar. */
const isHole = (position: Position, at: Square, color: Color): boolean =>
  !find(position, opposite(color), 'p').some((other) => Math.abs(fileOf(other) - fileOf(at)) === 1 && rankOf(other, color) > rankOf(at, color));
const isOutpost = (position: Position, at: Square, color: Color): boolean =>
  rankOf(at, color) >= 4 && rankOf(at, color) <= 6 && isHole(position, at, color) && attackers(position, at, color).some((from) => typeAt(position, from) === 'p');
/** Cuántos peones están en el color de casillas de un alfil. */
const shade = (square: Square): number => (fileOf(square) + Math.floor(square / 8)) % 2;
const sameShade = (position: Position, bishop: Square): number => find(position, position.board[bishop]!.color, 'p').filter((at) => shade(at) === shade(bishop)).length;
const ahead = ({ at }: Line): number => material(at[0]!, at[0]!.turn) - material(at[0]!, opposite(at[0]!.turn));
const pieces = (position: Position): string => [...position.board].filter(Boolean).map((piece) => piece!.type).filter((type) => type !== 'k' && type !== 'p').sort().join('');
const CENTRE = [27, 28, 35, 36];
const NAMED = ['operaMate', 'bodenMate', 'pillsburysMate', 'hookMate', 'dovetailMate', 'swallowstailMate', 'morphysMate'];

/** La dama propia está atacada por algo que vale menos. */
const isQueenHit = ({ at }: Line): boolean => find(at[0]!, at[0]!.turn, 'q').some((queen) => attackers(at[0]!, queen, opposite(at[0]!.turn)).some((from) => typeAt(at[0]!, from) !== 'q' && typeAt(at[0]!, from) !== 'k'));
const hasPair = (line: Line): boolean => find(line.at[0]!, me(line), 'b').length === 2 && find(line.at[0]!, enemyOf(line), 'b').length < 2;
/** Las dos figuras participan, y ninguna más. */
const together = (a: PieceType, b: PieceType) => ({ at, moves }: Line): boolean => {
  const used = moves.flatMap((move, ply) => (ply % 2 === 0 ? [typeAt(at[ply]!, move.from)!] : []));
  return used.includes(a) && used.includes(b) && used.every((type) => type === a || type === b);
};
const exchangeSac = (line: Line): boolean => mover(line) === 'r' && ['n', 'b'].includes(typeAt(line.at[0]!, line.moves[0]!.to)!) && line.moves[1]!.to === line.moves[0]!.to;

export const RULES: Readonly<Record<string, Rule>> = {
  // Táctica
  'sueltas-1': { theme: 'hangingPiece', from: 500, to: 850, own: [2], fits: ({ at, moves }) => isCapture(at[0]!, moves[0]!) && typeAt(at[0]!, moves[0]!.to) !== 'p' && attackers(at[0]!, moves[0]!.to, opposite(at[0]!.turn)).length === 0 },
  'sueltas-2': { theme: 'short', without: ['mate', 'pin', 'fork', 'deflection'], from: 600, to: 950, own: [2], fits: (line) => {
    const { at, moves } = line;
    const to = moves[0]!.to;
    const defended = attackers(at[0]!, to, enemyOf(line)).length;
    return isCapture(at[0]!, moves[0]!) && defended > 0 && attackers(at[0]!, to, at[0]!.turn).length > defended && moves[1]!.to === to && moves[2]!.to === to && typeAt(at[0]!, to) !== 'p';
  } },
  'sueltas-3': { theme: 'trappedPiece', from: 900, to: 1200, own: [2], fits: ({ at, moves }) => !isCapture(at[0]!, moves[0]!) && isCapture(at[2]!, moves[2]!) && typeAt(at[2]!, moves[2]!.to) !== 'p' },
  'sueltas-x': { theme: 'hangingPiece', from: 900, to: 1150, own: [2], fits: ({ at, moves }) => isCapture(at[0]!, moves[0]!) },
  'doble-1': { theme: 'fork', from: 600, to: 1000, own: [2], fits: forks('n') },
  'doble-2': { theme: 'fork', from: 700, to: 1150, own: [2], fits: forks('p') },
  'doble-3': { theme: 'fork', from: 700, to: 1100, own: [2], fits: forks('q') },
  'doble-4': { theme: 'fork', from: 800, to: 1200, own: [2], fits: forks('r', 'b', 'k') },
  'doble-x': { theme: 'fork', from: 1050, to: 1300, own: [2, 3], fits: (line) => prey(line).length >= 2 },
  'clavada-1': { theme: 'pin', from: 800, to: 1150, own: [2], fits: (line) => {
    const { at, moves } = line;
    const made = pinned(at[1]!, enemyOf(line)).filter((square) => !pinned(at[0]!, enemyOf(line)).includes(square));
    return quietSlider(line) && !isCapture(at[0]!, moves[0]!) && made.includes(moves[2]!.to);
  } },
  'clavada-2': { theme: 'pin', from: 850, to: 1250, own: [2], fits: (line) => {
    const { at, moves } = line;
    return !isCapture(at[0]!, moves[0]!) && !slider(typeAt(at[0]!, moves[0]!.from)) && pinned(at[0]!, enemyOf(line)).includes(moves[2]!.to) && moves[2]!.from === moves[0]!.to;
  } },
  'clavada-3': { theme: 'pin', without: ['mateIn1'], from: 800, to: 1250, own: [1, 2], fits: (line) => {
    const { at, moves } = line;
    const to = moves[0]!.to;
    const guards = attackers(at[1]!, to, enemyOf(line));
    const stuck = pinned(at[1]!, enemyOf(line));
    return typeAt(at[1]!, to) !== 'p' && guards.length > 0 && guards.every((from) => stuck.includes(from));
  } },
  'clavada-4': { theme: 'short', without: ['mate'], from: 900, to: 1400, own: [2], fits: ({ at, moves }) => {
    const color = at[0]!.turn;
    const [before, after] = [pinned(at[0]!, color).filter((square) => typeAt(at[0]!, square) !== 'p'), pinned(at[1]!, color)];
    return before.length === 1 && after.length === 0 && !isInCheck(at[0]!) && typeAt(at[0]!, moves[0]!.from) !== 'q'
      // La figura liberada es la que después captura.
      && moves[2]!.from === before[0] && isCapture(at[2]!, moves[2]!);
  } },
  'clavada-5': { theme: 'middlegame', from: 1000, to: 1500, own: [2, 3], fits: ({ at, moves }) => {
    const color = at[0]!.turn;
    return typeAt(at[0]!, moves[0]!.from) === 'n' && !pinned(at[0]!, color).includes(moves[0]!.from) && pinned(at[0]!, color, 'q').includes(moves[0]!.from)
      && attackers(at[0]!, at[0]!.board.findIndex((piece) => piece?.type === 'q' && piece.color === color), opposite(color)).length === 0;
  } },
  'clavada-x': { theme: 'pin', without: ['mateIn1'], from: 1250, to: 1550, own: [2, 3] },
  'enfilada-1': { theme: 'skewer', from: 700, to: 1200, own: [2], fits: (line) => quietSlider(line) && isInCheck(line.at[1]!) && typeAt(line.at[2]!, line.moves[2]!.to) !== 'p' && !isAttacked(line.at[1]!, line.moves[2]!.to, line.at[0]!.turn) },
  'enfilada-2': { theme: 'skewer', from: 1000, to: 1600, own: [2], fits: (line) => quietSlider(line) && !isInCheck(line.at[1]!) && !isAttacked(line.at[1]!, line.moves[2]!.to, line.at[0]!.turn) },
  'enfilada-3': { theme: 'xRayAttack', from: 1000, to: 1500, own: [2] },
  'enfilada-x': { theme: 'skewer', from: 1350, to: 1650, own: [2, 3] },
  'descubierta-1': { theme: 'discoveredAttack', without: ['discoveredCheck', 'doubleCheck', 'mate'], from: 1000, to: 1400, own: [2], fits: (line) => {
    const { at, moves } = line;
    const target = moves[2]!.to;
    // La que captura al final no es la que se movió: estaba detrás, tapada.
    return moves[2]!.from !== moves[0]!.to && typeAt(at[2]!, target) !== 'p' && attackers(at[1]!, target, at[0]!.turn).includes(moves[2]!.from) && !attackers(at[0]!, target, at[0]!.turn).includes(moves[2]!.from);
  } },
  'descubierta-2': { theme: 'discoveredCheck', without: ['doubleCheck', 'mate'], from: 1000, to: 1500, own: [2], fits: (line) => isInCheck(line.at[1]!) },
  'descubierta-3': { theme: 'doubleCheck', from: 1000, to: 1600, own: [2, 3], fits: ({ at, moves }) => {
    const double = (ply: number): boolean => {
      const position = at[ply + 1];
      return Boolean(position && moves[ply]) && attackers(position!, position!.board.findIndex((piece) => piece?.type === 'k' && piece.color === position!.turn), opposite(position!.turn)).length === 2;
    };
    return double(0) || double(2);
  } },
  'descubierta-x': { theme: 'discoveredAttack', from: 1500, to: 1800, own: [2, 3] },
  'defensor-1': { theme: 'capturingDefender', from: 1100, to: 1500, own: [2], fits: (line) => {
    const { at, moves } = line;
    return attackers(at[0]!, moves[2]!.to, enemyOf(line)).includes(moves[0]!.to);
  } },
  'defensor-2': { theme: 'deflection', from: 1200, to: 1600, own: [2], fits: ({ at, moves }) => moves[1]!.to === moves[0]!.to && attackers(at[0]!, moves[2]!.to, opposite(at[0]!.turn)).includes(moves[1]!.from) },
  'defensor-3': { theme: 'attraction', from: 1200, to: 1700, own: [2, 3], fits: ({ at, moves }) => moves[1]!.to === moves[0]!.to && ['k', 'q', 'r'].includes(typeAt(at[1]!, moves[1]!.from)!) },
  'defensor-x': { theme: 'deflection', from: 1600, to: 1900, own: [2, 3] },
  'combinar-1': { theme: 'intermezzo', from: 1300, to: 1800, own: [2, 3] },
  'combinar-2': { theme: 'clearance', from: 1400, to: 1900, own: [2, 3] },
  'combinar-3': { theme: 'quietMove', without: ['endgame'], from: 1500, to: 2000, own: [2, 3], fits: ({ at, moves }) => !isCapture(at[0]!, moves[0]!) && !isInCheck(at[1]!) },
  'combinar-4': { theme: 'veryLong', without: ['endgame'], from: 1700, to: 2150, own: [4] },
  'combinar-x': { theme: 'sacrifice', without: ['endgame'], from: 2000, to: 2350, own: [3, 4] },
  // Mates
  'pasillo-1': { theme: 'backRankMate', from: 500, to: 950, own: [1] },
  'pasillo-2': { theme: 'backRankMate', from: 800, to: 1250, own: [2] },
  'pasillo-x': { theme: 'backRankMate', from: 1050, to: 1450, own: [2, 3] },
  'mate-dama-1': { theme: 'mateIn1', from: 500, to: 900, own: [1], fits: (line) => mover(line) === 'q' && near(line.moves[0]!.to, kingOf(line.at[1]!, enemyOf(line))) === 1 },
  'mate-dama-2': { theme: 'mateIn1', from: 600, to: 1100, own: [1], fits: (line) => mover(line) === 'q' && near(line.moves[0]!.to, kingOf(line.at[1]!, enemyOf(line))) >= 3 },
  'mate-dama-3': { theme: ['epauletteMate', 'swallowstailMate', 'dovetailMate'], from: 800, to: 1300, own: [1], fits: by('q') },
  'mate-dama-x': { theme: 'mateIn2', from: 950, to: 1300, own: [2], fits: (line) => mover(line) === 'q' && finisher(line) === 'q' },
  'mate-torre-1': { theme: 'mateIn1', without: ['backRankMate'], from: 500, to: 850, own: [1], fits: (line) => {
    const { at, moves } = line;
    // La otra torre, o la dama, cierra la línea de al lado.
    const king = kingOf(at[1]!, enemyOf(line));
    const [move] = moves;
    const along = Math.floor(move!.to / 8) === Math.floor(king / 8);
    return mover(line) === 'r' && find(at[1]!, me(line), 'r', 'q').some((other) => other !== move!.to && (along ? Math.abs(Math.floor(other / 8) - Math.floor(king / 8)) === 1 : Math.abs(fileOf(other) - fileOf(king)) === 1));
  } },
  'mate-torre-2': { theme: 'arabianMate', from: 700, to: 1200, own: [1, 2], fits: (line) => finisher(line) === 'r' },
  'mate-torre-3': { theme: 'anastasiaMate', from: 850, to: 1400, own: [2, 3] },
  'mate-torre-x': { theme: ['mateIn2'], without: ['backRankMate'], from: 1000, to: 1400, own: [2], fits: (line) => mover(line) === 'r' && finisher(line) === 'r' },
  'coz-1': { theme: 'smotheredMate', from: 700, to: 1200, own: [1] },
  'coz-2': { theme: 'smotheredMate', from: 900, to: 1500, own: [2, 3] },
  'coz-x': { theme: 'smotheredMate', from: 1100, to: 1700, own: [2, 3, 4] },
  'mate-sacrificio-1': { theme: 'attraction', from: 1000, to: 1500, own: [2], fits: (line) => gives(line) && typeAt(line.at[1]!, line.moves[1]!.from) === 'k' && isInCheck(line.at.at(-1)!) && legalMoves(line.at.at(-1)!).length === 0 },
  'mate-sacrificio-2': { theme: 'deflection', from: 1000, to: 1500, own: [2], fits: (line) => gives(line) && typeAt(line.at[1]!, line.moves[1]!.from) !== 'k' && isInCheck(line.at.at(-1)!) && legalMoves(line.at.at(-1)!).length === 0 },
  'mate-sacrificio-3': { theme: 'mateIn3', from: 1200, to: 1700, own: [3], fits: gives },
  'mate-sacrificio-x': { theme: ['mateIn2', 'mateIn3'], from: 1450, to: 1850, own: [2, 3], fits: gives },
  'mate-nombre-1': { theme: 'operaMate', from: 850, to: 1400, own: [1, 2] },
  'mate-nombre-2': { theme: 'bodenMate', from: 850, to: 1400, own: [1, 2] },
  'mate-nombre-3': { theme: 'pillsburysMate', from: 900, to: 1500, own: [1, 2] },
  'mate-nombre-4': { theme: 'hookMate', from: 950, to: 1550, own: [1, 2] },
  'mate-nombre-x': { theme: NAMED, from: 1400, to: 1800, own: [2, 3] },
  'mate-red-1': { theme: 'mateIn2', from: 1400, to: 1900, own: [2], fits: quiet },
  'mate-red-2': { theme: 'mateIn3', from: 1500, to: 2000, own: [3], fits: (line) => quiet(line) || (!takes(line, 2) && !checks(line, 2)) },
  'mate-red-3': { theme: ['mateIn4', 'mateIn5'], from: 1700, to: 2200, own: [4, 5] },
  'mate-red-x': { theme: ['mateIn3', 'mateIn4'], from: 2000, to: 2350, own: [3, 4] },
  // Ataque
  'f7-1': { theme: 'attackingF2F7', from: 600, to: 1100, own: [1, 2], fits: ({ at, moves }) => rankOf(moves[0]!.to, at[0]!.turn) === 7 && fileOf(moves[0]!.to) === 5 },
  'f7-2': { theme: 'attackingF2F7', from: 1000, to: 1600, own: [2, 3], fits: (line) => fileOf(line.moves[0]!.to) === 5 && line.moves[1]?.to === line.moves[0]!.to },
  'f7-x': { theme: 'attackingF2F7', from: 1300, to: 1800, own: [2, 3] },
  'lineas-1': { theme: ['kingsideAttack', 'queensideAttack', 'exposedKing'], from: 1100, to: 1700, own: [2, 3], fits: (line) => mover(line) === 'p' && near(line.moves[0]!.to, kingOf(line.at[0]!, enemyOf(line))) <= 3 },
  'lineas-2': { theme: ['kingsideAttack', 'queensideAttack', 'exposedKing'], without: ['mateIn1'], from: 1000, to: 1600, own: [2, 3], fits: (line) => by('r', 'q')(line) && !takes(line) && openFile(line.at[0]!, fileOf(line.moves[0]!.to)) && fileOf(line.moves[0]!.from) !== fileOf(line.moves[0]!.to) },
  'lineas-3': { theme: 'opening', without: ['mateIn1'], from: 1000, to: 1600, own: [2, 3], fits: (line) => {
    const king = kingOf(line.at[0]!, enemyOf(line));
    return wing(king) === 'c' && rankOf(king, enemyOf(line)) === 1 && [3, 4].includes(fileOf(line.moves[0]!.to)) && checks(line) && !by('p')(line);
  } },
  'lineas-x': { theme: ['kingsideAttack', 'queensideAttack', 'exposedKing'], from: 1500, to: 1900, own: [2, 3] },
  'enroque-ataque-1': { theme: 'kingsideAttack', from: 1100, to: 1700, own: [2], fits: (line) => quiet(line) && castled(line.at[0]!, enemyOf(line)) === 'k' },
  'enroque-ataque-2': { theme: 'kingsideAttack', from: 900, to: 1500, own: [2, 3], fits: (line) => finisher(line) === 'q' && isInCheck(line.at.at(-1)!) && legalMoves(line.at.at(-1)!).length === 0 && castled(line.at[0]!, enemyOf(line)) === 'k' && attackers(line.at.at(-1)!, line.moves.at(-1)!.to, me(line)).some((from) => typeAt(line.at.at(-1)!, from) === 'b') },
  'enroque-ataque-3': { theme: ['deflection', 'capturingDefender'], from: 1200, to: 1700, own: [2, 3], fits: (line) => castled(line.at[0]!, enemyOf(line)) === 'k' && wing(line.moves[2]!.to) === 'k' && takes(line) },
  'enroque-ataque-x': { theme: 'kingsideAttack', from: 1600, to: 2000, own: [2, 3], fits: (line) => castled(line.at[0]!, enemyOf(line)) === 'k' },
  'h7-1': { theme: ['sacrifice', 'kingsideAttack', 'discoveredAttack', 'attraction'], from: 1000, to: 1700, own: [2, 3, 4], fits: (line) => mover(line) === 'b' && takes(line) && checks(line) && fileOf(line.moves[0]!.to) === 7 && rankOf(line.moves[0]!.to, me(line)) === 7 && line.moves[1]!.to === line.moves[0]!.to },
  'h7-2': { theme: ['sacrifice', 'kingsideAttack', 'attraction'], from: 1100, to: 1700, own: [2, 3, 4], fits: (line) => by('r', 'q')(line) && gives(line) && fileOf(line.moves[0]!.to) === 7 && rankOf(line.moves[0]!.to, me(line)) >= 7 },
  'h7-x': { theme: ['sacrifice', 'kingsideAttack', 'attraction'], from: 1500, to: 2000, own: [2, 3, 4], fits: (line) => takes(line) && gives(line) && fileOf(line.moves[0]!.to) === 7 && rankOf(line.moves[0]!.to, me(line)) === 7 },
  'opuestos-1': { theme: 'middlegame', from: 1200, to: 1800, own: [2, 3], fits: (line) => {
    const [mine, theirs] = [castled(line.at[0]!, me(line)), castled(line.at[0]!, enemyOf(line))];
    return mover(line) === 'p' && mine !== null && theirs !== null && mine !== theirs && wing(line.moves[0]!.to) === theirs;
  } },
  'opuestos-2': { theme: ['kingsideAttack', 'queensideAttack', 'sacrifice'], from: 1200, to: 1800, own: [2, 3], fits: (line) => {
    const [mine, theirs] = [castled(line.at[0]!, me(line)), castled(line.at[0]!, enemyOf(line))];
    return mine !== null && theirs !== null && mine !== theirs && !by('p')(line) && near(line.moves[0]!.to, kingOf(line.at[0]!, enemyOf(line))) <= 2;
  } },
  'opuestos-x': { theme: 'middlegame', from: 1600, to: 2100, own: [3, 4], fits: (line) => {
    const [mine, theirs] = [castled(line.at[0]!, me(line)), castled(line.at[0]!, enemyOf(line))];
    return mine !== null && theirs !== null && mine !== theirs && near(line.moves[0]!.to, kingOf(line.at[0]!, enemyOf(line))) <= 3;
  } },
  'romper-1': { theme: ['sacrifice', 'kingsideAttack'], from: 1200, to: 1800, own: [2, 3, 4], fits: (line) => castled(line.at[0]!, enemyOf(line)) === 'k' && takes(line) && gives(line) && fileOf(line.moves[0]!.to) === 6 && rankOf(line.moves[0]!.to, me(line)) === 7 },
  'romper-2': { theme: ['sacrifice', 'kingsideAttack'], from: 1300, to: 1900, own: [2, 3, 4], fits: (line) => castled(line.at[0]!, enemyOf(line)) === 'k' && gives(line) && rankOf(line.moves[0]!.to, me(line)) === 6 && fileOf(line.moves[0]!.to) >= 5 },
  'romper-3': { theme: ['sacrifice', 'kingsideAttack'], from: 1300, to: 1900, own: [2, 3, 4], fits: (line) => mover(line) === 'n' && castled(line.at[0]!, enemyOf(line)) === 'k' && gives(line) && wing(line.moves[0]!.to) === 'k' },
  'romper-x': { theme: ['sacrifice', 'kingsideAttack'], from: 1750, to: 2150, own: [3, 4], fits: (line) => castled(line.at[0]!, enemyOf(line)) === 'k' && gives(line) && wing(line.moves[0]!.to) === 'k' },
  'intuir-1': { theme: 'sacrifice', without: ['mate', 'endgame'], from: 1700, to: 2200, own: [3, 4], fits: (line) => gives(line) && near(line.moves[0]!.to, kingOf(line.at[0]!, enemyOf(line))) <= 2 },
  'intuir-2': { theme: 'sacrifice', without: ['mate', 'endgame'], from: 1800, to: 2300, own: [3, 4], fits: (line) => gives(line) && !checks(line) },
  'intuir-x': { theme: 'sacrifice', without: ['mate', 'endgame'], from: 2200, to: 2500, own: [3, 4, 5], fits: gives },
  // Defensa
  'parar-1': { theme: 'defensiveMove', from: 800, to: 1300, own: [1, 2], fits: (line) => mover(line) === 'k' },
  'parar-2': { theme: ['defensiveMove', 'advantage', 'crushing'], from: 700, to: 1300, own: [1, 2], fits: (line) => isInCheck(line.at[0]!) && !takes(line) && mover(line) !== 'k' },
  'parar-3': { theme: ['defensiveMove', 'advantage', 'crushing'], from: 700, to: 1200, own: [1, 2], fits: (line) => isInCheck(line.at[0]!) && takes(line) && attackers(line.at[0]!, kingOf(line.at[0]!, me(line)), enemyOf(line)).includes(line.moves[0]!.to) },
  'parar-x': { theme: 'defensiveMove', from: 1200, to: 1550, own: [1, 2] },
  'cambiar-1': { theme: ['advantage', 'crushing', 'equality'], without: ['mate'], from: 800, to: 1400, own: [2, 3], fits: (line) => typeAt(line.at[0]!, line.moves[0]!.to) === 'q' && mover(line) === 'q' && line.moves[1]!.to === line.moves[0]!.to },
  'cambiar-2': { theme: 'endgame', without: ['mate'], from: 1000, to: 1600, own: [2, 3], fits: (line) => by('r', 'b', 'n')(line) && Math.abs(VALUE[mover(line)] - (line.at[0]!.board[line.moves[0]!.to] ? VALUE[typeAt(line.at[0]!, line.moves[0]!.to)!] : 0)) === 0 && line.moves[1]!.to === line.moves[0]!.to && material(line.at[0]!, me(line)) >= material(line.at[0]!, enemyOf(line)) },
  'cambiar-x': { theme: ['advantage', 'crushing', 'equality'], without: ['mate'], from: 1300, to: 1700, own: [2, 3], fits: (line) => !by('p')(line) && line.at[0]!.board[line.moves[0]!.to] != null && VALUE[mover(line)] === VALUE[typeAt(line.at[0]!, line.moves[0]!.to)!] && line.moves[1]!.to === line.moves[0]!.to },
  'devolver-1': { theme: ['sacrifice', 'attraction', 'deflection', 'clearance', 'veryLong'], without: ['mate'], skip: 1, from: 1500, to: 2100, own: [2, 3], fits: (line) => gives(line) && ahead(line) >= 2 },
  'devolver-2': { theme: ['long', 'veryLong'], without: ['mate'], skip: 1, from: 1500, to: 2100, own: [2, 3], fits: (line) => gives(line) && ahead(line) >= 1 && pieces(line.at.at(-1)!).length <= pieces(line.at[0]!).length - 2 },
  'devolver-x': { theme: ['long', 'veryLong'], without: ['mate'], skip: 1, from: 1900, to: 2300, own: [2, 3], fits: (line) => gives(line) && ahead(line) >= 1 },
  'cuidar-1': { theme: 'defensiveMove', without: ['endgame'], from: 1200, to: 1800, own: [1, 2], fits: (line) => mover(line) === 'p' && castled(line.at[0]!, me(line)) !== null && near(line.moves[0]!.from, kingOf(line.at[0]!, me(line))) <= 2 },
  'cuidar-2': { theme: 'defensiveMove', without: ['endgame'], from: 1200, to: 1800, own: [1, 2], fits: (line) => by('n', 'b', 'r', 'q')(line) && !takes(line) && castled(line.at[0]!, me(line)) !== null && near(line.moves[0]!.to, kingOf(line.at[0]!, me(line))) <= 2 },
  'cuidar-3': { theme: 'defensiveMove', without: ['endgame'], from: 1200, to: 1800, own: [1, 2], fits: (line) => mover(line) === 'k' && castled(line.at[0]!, me(line)) !== null },
  'cuidar-x': { theme: 'defensiveMove', without: ['endgame'], from: 1700, to: 2100, own: [1, 2, 3], fits: (line) => castled(line.at[0]!, me(line)) !== null },
  'contra-1': { theme: ['middlegame'], without: ['mate'], from: 1100, to: 1700, own: [2, 3], fits: (line) => isQueenHit(line) && checks(line) && mover(line) !== 'q' },
  'contra-2': { theme: ['middlegame'], without: ['mate'], from: 1300, to: 1900, own: [2, 3], fits: (line) => isQueenHit(line) && !checks(line) && mover(line) !== 'q' && !takes(line) },
  'contra-x': { theme: ['middlegame'], from: 1700, to: 2100, own: [2, 3], fits: (line) => isQueenHit(line) && mover(line) !== 'q' },
  'tablas-1': { theme: 'equality', from: 1000, to: 1700, own: [1, 2, 3, 4], fits: (line) => line.moves.every((_, ply) => ply % 2 === 1 || checks(line, ply)) },
  'tablas-x': { theme: 'equality', from: 1200, to: 1900, own: [2, 3, 4], fits: (line) => checks(line) && ahead(line) < 0 },
  // Peones
  'pasado-1': { theme: 'advancedPawn', from: 700, to: 1200, own: [2], fits: (line) => mover(line) === 'p' && !line.moves[0]!.promotion && !takes(line) && isPassed(line.at[0]!, line.moves[0]!.from) },
  'pasado-2': { theme: 'promotion', from: 800, to: 1400, own: [2, 3], fits: (line) => mover(line) !== 'p' && line.moves.some((move, ply) => ply % 2 === 0 && move.promotion) },
  'pasado-3': { theme: ['endgame'], from: 1000, to: 1600, own: [2, 3], fits: (line) => {
    const front = find(line.at[0]!, enemyOf(line), 'p').filter((at) => rankOf(at, enemyOf(line)) >= 5 && isPassed(line.at[0]!, at)).map((at) => at + (me(line) === 'w' ? -8 : 8));
    return by('r', 'b', 'n', 'k')(line) && !takes(line) && !checks(line) && front.includes(line.moves[0]!.to);
  } },
  'pasado-x': { theme: ['advancedPawn', 'promotion'], from: 1350, to: 1750, own: [2, 3] },
  'doblados-1': { theme: ['endgame', 'middlegame'], without: ['mate'], from: 900, to: 1400, own: [2], fits: (line) => wins((at, square) => isDoubled(at, square) && isIsolated(at, square))(line) && !checks(line) },
  'doblados-2': { theme: ['endgame', 'middlegame'], without: ['mate'], from: 1100, to: 1700, own: [2, 3], fits: (line) => {
    const { at, moves } = line;
    return takes(line) && !by('p')(line) && moves[1]!.to === moves[0]!.to && typeAt(at[1]!, moves[1]!.from) === 'p' && isDoubled(at[2]!, moves[1]!.to) && !isDoubled(at[1]!, moves[1]!.from);
  } },
  'doblados-x': { theme: ['endgame', 'middlegame'], without: ['mate'], from: 1350, to: 1750, own: [2, 3], fits: wins(isDoubled) },
  'aislado-1': { theme: ['endgame', 'middlegame'], without: ['mate'], from: 900, to: 1500, own: [2], fits: (line) => !takes(line) && !checks(line) && wins((at, square) => isIsolated(at, square) && !isDoubled(at, square))(line) },
  'aislado-2': { theme: 'middlegame', without: ['mate'], from: 1200, to: 1800, own: [2, 3], fits: (line) => {
    const { at, moves } = line;
    const front = find(at[0]!, enemyOf(line), 'p').filter((square) => isIsolated(at[0]!, square) && [2, 3, 4].includes(fileOf(square))).map((square) => square + (me(line) === 'w' ? -8 : 8));
    return by('n', 'b', 'r', 'q')(line) && front.includes(moves[0]!.to);
  } },
  'aislado-x': { theme: ['endgame', 'middlegame'], without: ['mate'], from: 1500, to: 1900, own: [2, 3], fits: (line) => !checks(line) && wins((at, square) => isIsolated(at, square) && !isDoubled(at, square))(line) },
  'retrasado-1': { theme: ['endgame', 'middlegame'], without: ['mate'], from: 1000, to: 1600, own: [2, 3], fits: (line) => !checks(line) && wins(isBackward)(line) },
  'retrasado-2': { theme: ['endgame', 'middlegame'], without: ['mate'], from: 1200, to: 1800, own: [2, 3], fits: (line) => {
    const { at, moves } = line;
    const front = find(at[0]!, enemyOf(line), 'p').filter((square) => isBackward(at[0]!, square)).map((square) => square + (me(line) === 'w' ? -8 : 8));
    return by('n', 'b', 'r', 'q')(line) && front.includes(moves[0]!.to);
  } },
  'retrasado-x': { theme: ['endgame', 'middlegame'], without: ['mate'], from: 1500, to: 1950, own: [2, 3], fits: wins(isBackward) },
  'cadenas-1': { theme: ['endgame', 'middlegame', 'opening'], without: ['mate'], from: 1000, to: 1700, own: [2, 3], fits: (line) => {
    const targets = find(line.at[0]!, enemyOf(line), 'p').filter((at) => isBase(line.at[0]!, at));
    return !checks(line) && (targets.includes(line.moves[0]!.to) || (mover(line) !== 'p' && targets.includes(line.moves[2]!.to) && takes(line, 2)));
  } },
  'cadenas-2': { theme: ['endgame', 'middlegame', 'opening'], without: ['mate'], from: 1200, to: 1800, own: [2, 3], fits: (line) => mover(line) === 'p' && !line.moves[0]!.promotion && !takes(line)
    && find(line.at[0]!, enemyOf(line), 'p').some((at) => attackers(line.at[0]!, at, enemyOf(line)).some((from) => typeAt(line.at[0]!, from) === 'p') && attackers(line.at[1]!, at, me(line)).includes(line.moves[0]!.to)) },
  'cadenas-x': { theme: ['endgame', 'middlegame'], without: ['mate'], from: 1600, to: 2000, own: [2, 3], fits: wins(isBase) },
  'mayorias-1': { theme: 'pawnEndgame', from: 900, to: 1600, own: [2, 3], fits: (line) => mover(line) === 'p' && !line.moves[0]!.promotion && !isPassed(line.at[0]!, line.moves[0]!.from) && find(line.at.at(-1)!, me(line), 'p', 'q').some((at) => typeAt(line.at.at(-1)!, at) === 'q' || isPassed(line.at.at(-1)!, at)) },
  'mayorias-2': { theme: 'pawnEndgame', from: 1000, to: 1700, own: [2, 3], fits: (line) => mover(line) === 'p' && isPassed(line.at[0]!, line.moves[0]!.from) && near(line.moves[0]!.from, kingOf(line.at[0]!, enemyOf(line))) >= 3 && !line.moves[0]!.promotion },
  'mayorias-x': { theme: 'pawnEndgame', from: 1550, to: 1900, own: [2, 3], fits: by('p') },
  'rupturas-1': { theme: 'pawnEndgame', from: 1100, to: 1800, own: [2, 3, 4], fits: (line) => mover(line) === 'p' && !line.moves[0]!.promotion && line.moves[1]!.to === line.moves[0]!.to && typeAt(line.at[1]!, line.moves[1]!.from) === 'p' },
  'rupturas-2': { theme: 'middlegame', without: ['mate'], from: 1300, to: 1900, own: [2, 3], fits: (line) => mover(line) === 'p' && !takes(line) && [2, 3, 4].includes(fileOf(line.moves[0]!.to)) && line.moves[1]!.to === line.moves[0]!.to },
  'rupturas-x': { theme: ['pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame'], from: 1750, to: 2200, own: [2, 3, 4], fits: (line) => mover(line) === 'p' && !line.moves[0]!.promotion && line.moves[1]!.to === line.moves[0]!.to },
  // Figuras
  'valor-1': { theme: ['advantage', 'crushing'], without: ['mate', 'hangingPiece'], from: 600, to: 1100, own: [2], fits: (line) => takes(line) && line.at[0]!.board[line.moves[0]!.to] != null && VALUE[typeAt(line.at[0]!, line.moves[0]!.to)!] >= VALUE[mover(line)] + 2 && line.moves[1]!.to === line.moves[0]!.to },
  'valor-2': { theme: 'opening', without: ['mate'], from: 900, to: 1500, own: [2], fits: (line) => by('n', 'b')(line) && !takes(line) && rankOf(line.moves[0]!.from, me(line)) === 1 },
  'valor-3': { theme: 'opening', without: ['mate'], from: 900, to: 1500, own: [2, 3], fits: (line) => typeAt(line.at[0]!, line.moves[2]!.to) === 'q' && !takes(line) },
  'valor-x': { theme: 'opening', without: ['mate'], from: 1300, to: 1650, own: [2, 3] },
  'columnas-1': { theme: ['middlegame', 'rookEndgame'], from: 1000, to: 1600, own: [2, 3], fits: (line) => mover(line) === 'r' && quiet(line) && fileOf(line.moves[0]!.from) !== fileOf(line.moves[0]!.to) && openFile(line.at[0]!, fileOf(line.moves[0]!.to)) },
  'columnas-2': { theme: ['middlegame', 'rookEndgame'], from: 1000, to: 1600, own: [2, 3], fits: (line) => mover(line) === 'r' && !takes(line) && rankOf(line.moves[0]!.to, me(line)) === 7 && rankOf(line.moves[0]!.from, me(line)) < 7 },
  'columnas-3': { theme: ['middlegame', 'endgame'], from: 1100, to: 1700, own: [2, 3], fits: (line) => {
    const { at, moves } = line;
    const file = fileOf(moves[0]!.to);
    return by('r', 'q')(line) && !takes(line) && fileOf(moves[0]!.from) !== file && find(at[1]!, me(line), 'r', 'q').filter((square) => fileOf(square) === file).length >= 2;
  } },
  'columnas-x': { theme: ['middlegame', 'endgame'], from: 1550, to: 1950, own: [2, 3], fits: (line) => mover(line) === 'r' && !takes(line) && openFile(line.at[0]!, fileOf(line.moves[0]!.to)) },
  'alfiles-1': { theme: ['middlegame', 'endgame'], without: ['mate'], from: 1000, to: 1600, own: [2, 3], fits: (line) => {
    const [own] = find(line.at[0]!, me(line), 'b');
    return mover(line) === 'b' && !takes(line) && find(line.at[0]!, me(line), 'b').length === 1 && find(line.at[0]!, me(line), 'p').length >= 4 && sameShade(line.at[0]!, own!) <= 1;
  } },
  'alfiles-2': { theme: ['bishopEndgame', 'endgame'], without: ['mate'], from: 1200, to: 1900, own: [2, 3], fits: (line) => {
    const theirs = find(line.at[0]!, enemyOf(line), 'b');
    return theirs.length === 1 && ['bb', 'bn'].includes(pieces(line.at[0]!)) && find(line.at[0]!, enemyOf(line), 'p').length >= 3 && sameShade(line.at[0]!, theirs[0]!) >= find(line.at[0]!, enemyOf(line), 'p').length - 1;
  } },
  'alfiles-x': { theme: 'bishopEndgame', from: 1600, to: 2000, own: [2, 3], fits: (line) => find(line.at[0]!, me(line), 'p').length >= 3 },
  'puestos-1': { theme: 'middlegame', from: 1100, to: 1700, own: [2, 3], fits: (line) => mover(line) === 'n' && !takes(line) && isOutpost(line.at[0]!, line.moves[0]!.to, me(line)) },
  'puestos-2': { theme: 'middlegame', from: 1100, to: 1700, own: [2, 3], fits: (line) => mover(line) === 'n' && isOutpost(line.at[0]!, line.moves[0]!.from, me(line)) && rankOf(line.moves[0]!.from, me(line)) >= 5 },
  'puestos-x': { theme: 'middlegame', from: 1600, to: 2000, own: [2, 3], fits: (line) => mover(line) === 'n' && (isOutpost(line.at[0]!, line.moves[0]!.to, me(line)) || isOutpost(line.at[0]!, line.moves[0]!.from, me(line))) },
  'pareja-1': { theme: 'middlegame', from: 1100, to: 1700, own: [2, 3], fits: (line) => hasPair(line) && mover(line) === 'b' && !takes(line) },
  'pareja-2': { theme: ['middlegame', 'endgame'], from: 1200, to: 1800, own: [2, 3], fits: (line) => hasPair(line) && mover(line) === 'b' && typeAt(line.at[2]!, line.moves[2]!.from) === 'b' && line.moves[2]!.from !== line.moves[0]!.to },
  'pareja-x': { theme: ['middlegame', 'endgame'], from: 1600, to: 2000, own: [2, 3], fits: (line) => hasPair(line) && mover(line) === 'b' },
  'cooperar-1': { theme: ['middlegame', 'endgame'], from: 1100, to: 1700, own: [2, 3], fits: together('q', 'n') },
  'cooperar-2': { theme: ['middlegame', 'endgame'], from: 1100, to: 1700, own: [2, 3], fits: together('r', 'b') },
  'cooperar-3': { theme: ['middlegame', 'endgame'], from: 1100, to: 1700, own: [2, 3], fits: together('r', 'n') },
  'cooperar-x': { theme: ['middlegame', 'endgame'], from: 1600, to: 2100, own: [3, 4], fits: (line) => new Set(line.moves.filter((_, ply) => ply % 2 === 0).map((move, i) => typeAt(line.at[i * 2]!, move.from))).size >= 3 },
  'calidad-1': { theme: 'middlegame', from: 1300, to: 1900, own: [2, 3, 4], fits: (line) => exchangeSac(line) && near(line.moves[0]!.to, kingOf(line.at[0]!, enemyOf(line))) <= 3 },
  'calidad-2': { theme: ['middlegame', 'endgame'], from: 1300, to: 1900, own: [2, 3, 4], fits: (line) => exchangeSac(line) && near(line.moves[0]!.to, kingOf(line.at[0]!, enemyOf(line))) > 3 },
  'calidad-x': { theme: ['middlegame', 'endgame'], from: 1800, to: 2250, own: [2, 3, 4], fits: exchangeSac },
  // Estrategia
  'centro-1': { theme: ['opening', 'middlegame'], without: ['mate'], from: 1000, to: 1600, own: [2, 3], fits: (line) => mover(line) === 'p' && !takes(line) && CENTRE.includes(line.moves[0]!.to) },
  'centro-2': { theme: 'middlegame', without: ['mate'], from: 1100, to: 1700, own: [2, 3], fits: (line) => by('n', 'b', 'q')(line) && !takes(line) && !checks(line) && CENTRE.includes(line.moves[0]!.to) },
  'centro-x': { theme: ['opening', 'middlegame'], without: ['mate'], from: 1500, to: 1900, own: [2, 3], fits: (line) => !takes(line) && !checks(line) && CENTRE.includes(line.moves[0]!.to) },
  'debiles-1': { theme: 'middlegame', without: ['mateIn1'], from: 1200, to: 1800, own: [2, 3], fits: (line) => by('n', 'b', 'r')(line) && quiet(line) && rankOf(line.moves[0]!.to, me(line)) === 6 && isHole(line.at[0]!, line.moves[0]!.to, me(line)) },
  'debiles-2': { theme: ['middlegame', 'kingsideAttack'], without: ['mateIn1'], from: 1200, to: 1800, own: [2, 3], fits: (line) => {
    const theirs = enemyOf(line);
    // El hueco que deja mover el peón de g: casillas de alrededor del rey sin su alfil.
    const hole = [5, 7].map((file) => file + 8 * (theirs === 'b' ? 5 : 2));
    return by('q', 'b', 'n')(line) && !takes(line) && hole.includes(line.moves[0]!.to) && castled(line.at[0]!, theirs) === 'k' && !find(line.at[0]!, theirs, 'p').some((at) => fileOf(at) === 6 && rankOf(at, theirs) === 2);
  } },
  'debiles-x': { theme: 'middlegame', without: ['mateIn1'], from: 1700, to: 2100, own: [2, 3], fits: (line) => by('n', 'b', 'r', 'q')(line) && quiet(line) && rankOf(line.moves[0]!.to, me(line)) >= 6 && isHole(line.at[0]!, line.moves[0]!.to, me(line)) },
  'espacio-1': { theme: ['middlegame', 'opening'], without: ['mate'], from: 1100, to: 1700, own: [2, 3], fits: (line) => mover(line) === 'p' && quiet(line) && rankOf(line.moves[0]!.to, me(line)) >= 5 && !isPassed(line.at[0]!, line.moves[0]!.from) && prey(line).length > 0 },
  'espacio-2': { theme: 'trappedPiece', from: 1200, to: 1800, own: [2, 3], fits: (line) => mover(line) === 'p' && !takes(line) },
  'espacio-x': { theme: ['middlegame', 'opening'], without: ['mate'], from: 1600, to: 2000, own: [2, 3], fits: (line) => mover(line) === 'p' && quiet(line) && rankOf(line.moves[0]!.to, me(line)) >= 5 && !isPassed(line.at[0]!, line.moves[0]!.from) },
  'peor-1': { theme: 'middlegame', without: ['mateIn1'], from: 1200, to: 1800, own: [2, 3], fits: (line) => by('n', 'b', 'r')(line) && quiet(line) && rankOf(line.moves[0]!.from, me(line)) === 1 },
  'peor-2': { theme: 'endgame', without: ['mate', 'pawnEndgame'], from: 1100, to: 1800, own: [2, 3], fits: (line) => mover(line) === 'k' && !takes(line) && !isInCheck(line.at[0]!) && rankOf(line.moves[0]!.to, me(line)) > rankOf(line.moves[0]!.from, me(line)) },
  'peor-x': { theme: ['middlegame', 'endgame'], without: ['mateIn1'], from: 1700, to: 2100, own: [2, 3], fits: (line) => quiet(line) && by('n', 'b', 'r', 'k')(line) && rankOf(line.moves[0]!.from, me(line)) <= 2 && !isInCheck(line.at[0]!) },
  'plan-1': { theme: ['middlegame', 'endgame'], without: ['mate'], from: 1300, to: 1900, own: [3], fits: (line) => quiet(line) && line.moves[2]!.from === line.moves[0]!.to && !checks(line, 2) },
  'plan-2': { theme: ['middlegame', 'endgame'], without: ['mate'], from: 1500, to: 2100, own: [3, 4], fits: (line) => quiet(line) && !takes(line, 2) && !checks(line, 2) },
  'plan-x': { theme: ['middlegame', 'endgame'], without: ['mate'], from: 1900, to: 2300, own: [3, 4], fits: quiet },
  'debilidades-1': { theme: 'endgame', without: ['mate'], from: 1200, to: 1800, own: [2, 3], fits: (line) => by('r', 'b', 'q')(line) && quiet(line) && wing(line.moves[0]!.from) !== 'c' && wing(line.moves[0]!.to) !== 'c' && wing(line.moves[0]!.from) !== wing(line.moves[0]!.to) },
  'debilidades-2': { theme: ['endgame', 'middlegame'], without: ['mate'], from: 1300, to: 1900, own: [2, 3], fits: (line) => quiet(line) && !by('p')(line) && find(line.at[1]!, enemyOf(line), 'p').filter((at) => attackers(line.at[1]!, at, me(line)).includes(line.moves[0]!.to) && attackers(line.at[1]!, at, enemyOf(line)).length === 0).length >= 2 },
  'debilidades-x': { theme: 'endgame', without: ['mate', 'pawnEndgame'], from: 1800, to: 2200, own: [3, 4], fits: quiet },
  'profilaxis-1': { theme: 'defensiveMove', from: 1500, to: 2000, own: [1, 2, 3], fits: (line) => quiet(line) && !isInCheck(line.at[0]!) },
  'profilaxis-2': { theme: 'zugzwang', from: 1300, to: 1900, own: [2, 3], fits: quiet },
  'profilaxis-x': { theme: ['defensiveMove', 'zugzwang'], from: 1950, to: 2400, own: [2, 3], fits: (line) => quiet(line) && !isInCheck(line.at[0]!) },
  // Finales: los primeros se calculan en tools/endgames.ts
  'finales-menores-1': { theme: 'bishopEndgame', from: 1000, to: 1700, own: [2, 3], fits: (line) => mover(line) === 'b' },
  'finales-menores-2': { theme: 'knightEndgame', from: 1000, to: 1700, own: [2, 3], fits: (line) => mover(line) === 'n' },
  'finales-menores-3': { theme: 'endgame', without: ['mate'], from: 1100, to: 1800, own: [2, 3], fits: (line) => pieces(line.at[0]!) === 'bn' },
  'finales-menores-x': { theme: ['bishopEndgame', 'knightEndgame'], from: 1650, to: 2100, own: [2, 3, 4] },
  'finales-torres-1': { theme: 'rookEndgame', from: 1100, to: 1700, own: [2, 3], fits: (line) => mover(line) === 'r' && quiet(line) && find(line.at[0]!, me(line), 'p').concat(find(line.at[0]!, enemyOf(line), 'p')).some((at) => isPassed(line.at[0]!, at) && fileOf(at) === fileOf(line.moves[0]!.to) && rankOf(at, line.at[0]!.board[at]!.color) > rankOf(line.moves[0]!.to, line.at[0]!.board[at]!.color)) },
  'finales-torres-2': { theme: 'rookEndgame', from: 1100, to: 1700, own: [2, 3], fits: (line) => mover(line) === 'k' && !takes(line) },
  'finales-torres-x': { theme: 'rookEndgame', from: 1700, to: 2200, own: [2, 3, 4] },
};
