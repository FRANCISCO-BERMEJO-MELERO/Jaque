import { applyMove, isCapture, isInCheck, legalMoves, squareName, toUci } from '../rules/index.ts';
import type { Move, PieceType, Position } from '../rules/index.ts';
import { ATTACK } from './attack.ts';
import { BASICS } from './basics.ts';
import { DEFENCE } from './defence.ts';
import { FINALS } from './finals.ts';
import { MATES } from './mates.ts';
import { PAWNS } from './pawns.ts';
import { PIECES } from './pieces.ts';
import { STRATEGY } from './strategy.ts';
import { TACTICS } from './tactics.ts';

/**
 * Una posición que se resuelve. En `steps` se alternan las jugadas propias y las del rival, y cada una puede ser:
 * una o varias en UCI separadas por «|», «x» (cualquier captura), «xq» (capturar esa figura), «+» (jaque), «#» (mate),
 * «>e5» (llegar a esa casilla), «*» (cualquiera que permita terminar) o, para el rival, «~»: un paso de su rey.
 */
export interface Task {
  readonly fen: string;
  readonly say: string;
  readonly steps: readonly string[];
}
/** Lo que el tablero enseña antes de practicar. Cada escena es una frase, sus jugadas y, si hace falta, casillas señaladas. */
export interface Demo {
  readonly fen: string;
  readonly scenes: readonly (readonly [say: string, moves?: string, marks?: string])[];
}
export interface CourseLesson {
  readonly name: string;
  readonly demo: Demo;
  /** Las primeras, `HELPED`, con ayuda; las demás, sin ella. */
  readonly tasks: readonly Task[];
}
/** Lo que se escribe de un capítulo; el sitio que ocupa lo pone `CHAPTERS`. */
export interface Content {
  readonly id: string;
  readonly lessons: readonly CourseLesson[];
  /** Todas las que pueden salir; las de cada intento las elige `examTasks`. */
  readonly exam: readonly Task[];
}
/** Una casilla del tablero de aprender. */
export interface Chapter {
  readonly id: string;
  readonly name: string;
  /** 0 a 7, de izquierda a derecha y de abajo arriba, como en el tablero. */
  readonly column: number;
  readonly row: number;
  readonly lessons: readonly CourseLesson[];
  readonly exam: readonly Task[];
}

export const HELPED = 3;
/** Fallos que se perdonan en un examen. */
export const SLIPS = 1;

export const COLUMNS = ['Mates', 'Táctica', 'Ataque', 'Defensa', 'Peones', 'Figuras', 'Estrategia', 'Finales'] as const;
/** La fila de abajo: cómo se mueve todo. Hay que pasarla antes de que salgan los peones. */
export const BASE: readonly { readonly id: string; readonly name: string; readonly sign: PieceType | '#' | '0-0' }[] = [
  { id: 'torre', name: 'La torre', sign: 'r' }, { id: 'caballo', name: 'El caballo', sign: 'n' }, { id: 'alfil', name: 'El alfil', sign: 'b' }, { id: 'dama', name: 'La dama', sign: 'q' },
  { id: 'rey', name: 'El rey', sign: 'k' }, { id: 'peon', name: 'El peón', sign: 'p' }, { id: 'mate', name: 'Jaque y mate', sign: '#' }, { id: 'enroque', name: 'El enroque', sign: '0-0' },
];
/** El temario de cada columna, de la segunda fila a la octava. */
const PLAN: readonly (readonly string[])[] = [
  ['Mate del pasillo', 'Mates con la dama', 'Mates con las torres', 'Mate de la coz', 'Mates con sacrificio', 'Mates con nombre', 'Redes de mate'],
  ['Figuras sin defensa', 'Ataque doble', 'Clavada', 'Enfilada', 'Descubierta', 'Quitar la defensa', 'Combinaciones'],
  ['Atacar f7', 'Abrir líneas', 'Atacar el enroque', 'Sacrificio en h7', 'Enroques opuestos', 'Romper el enroque', 'Sacrificar sin calcularlo todo'],
  ['Parar una amenaza', 'Cambiar figuras', 'Devolver material', 'Defender el enroque', 'Contraataque', 'Jaque continuo', 'Fortalezas'],
  ['Peón pasado', 'Peones doblados', 'Peón aislado', 'Peón retrasado', 'Cadenas de peones', 'Mayorías', 'Rupturas'],
  ['Valor y desarrollo', 'Torres en columnas abiertas', 'Alfil bueno y malo', 'Puestos avanzados', 'Pareja de alfiles', 'Cooperación', 'Sacrificio de calidad'],
  ['El centro', 'Casillas débiles', 'Ventaja de espacio', 'La peor figura', 'Hacer un plan', 'Dos debilidades', 'Profilaxis'],
  ['Mate con dama', 'Mate con torre', 'La regla del cuadrado', 'La oposición', 'Casillas clave', 'Alfiles y caballos', 'Finales de torres'],
];
const WRITTEN: readonly (readonly Content[])[] = [MATES, TACTICS, ATTACK, DEFENCE, PAWNS, PIECES, STRATEGY, FINALS];

/** Las 64 casillas, en el orden del tablero: la 0 es a1. */
export const CHAPTERS: readonly Chapter[] = [
  ...BASE.map(({ id, name }, column) => ({ name, column, row: 0, ...BASICS.find((one) => one.id === id)! })),
  ...Array.from({ length: 56 }, (_, i): Chapter => {
    const [column, row] = [i % 8, Math.floor(i / 8) + 1];
    return { name: PLAN[column]![row - 1]!, column, row, ...WRITTEN[column]![row - 1]! };
  }),
];
export const chapterOf = (id: string): Chapter | undefined => CHAPTERS.find((one) => one.id === id);

/** Lo aprendido: las lecciones terminadas y los capítulos aprobados. */
export interface Learnt {
  readonly lessons: readonly string[];
  readonly chapters: Readonly<Record<string, unknown>>;
}
export const lessonKey = (chapter: Chapter, lesson: number): string => `${chapter.id}-${lesson + 1}`;
export const isPassed = ({ chapters }: Learnt, { id }: Chapter): boolean => id in chapters;
export const basePassed = (learnt: Learnt): boolean => CHAPTERS.slice(0, 8).every((one) => isPassed(learnt, one));
/** La casilla en la que está el peón de una columna: la primera sin aprobar. Con todas aprobadas, 8: ha coronado. */
export function pawnRow(learnt: Learnt, column: number): number {
  let row = 1;
  while (row < 8 && isPassed(learnt, CHAPTERS[row * 8 + column]!)) row++;
  return row;
}
/** La primera fila está abierta desde el principio; en cada columna, hasta donde haya llegado su peón. */
export const isUnlocked = (learnt: Learnt, one: Chapter): boolean =>
  one.row === 0 || isPassed(learnt, one) || (basePassed(learnt) && one.row <= pawnRow(learnt, one.column));
/** Por dónde seguir: lo primero abierto que falte. */
export const nextChapter = (learnt: Learnt): Chapter | undefined => CHAPTERS.find((one) => !isPassed(learnt, one) && isUnlocked(learnt, one));

/** Una posición de cada capítulo de la primera fila, para quien ya sabe mover. */
export const skipTasks = (): Task[] => CHAPTERS.slice(0, 8).map(({ exam }) => exam.at(-1)!);
/** Una tanda de `size` posiciones, repartidas de fáciles a difíciles. Dos seguidas no comparten ninguna si hay para dos. */
function batch(all: readonly Task[], size: number, round: number): Task[] {
  const batches = Math.max(1, Math.floor(all.length / size));
  return all.filter((_, i) => i % batches === round % batches).slice(0, size);
}
/** Las posiciones de un examen. En cada intento salen otras, para que aprobar no sea recordarlas. */
export const examTasks = ({ exam }: Chapter, round: number): Task[] => batch(exam, 6, round);
/** Tres posiciones para repasar un capítulo; en cada repaso salen otras. */
export const reviewTasks = ({ lessons, exam }: Chapter, round: number): Task[] =>
  batch([...exam, ...lessons.flatMap(({ tasks }) => tasks.slice(HELPED))], 3, round);

/** Las jugadas legales que cumplen un paso de `Task`. */
export function matches(position: Position, step: string): Move[] {
  const legal = legalMoves(position);
  if (step === '#' || step === '+') {
    return legal.filter((move) => {
      const after = applyMove(position, move);
      return isInCheck(after) && (step === '+' || legalMoves(after).length === 0);
    });
  }
  if (step === '~') return legal.filter((move) => position.board[move.from]!.type === 'k' && !isCapture(position, move));
  if (step[0] === 'x') return legal.filter((move) => isCapture(position, move) && (step === 'x' || position.board[move.to]?.type === step[1]));
  if (step === '*') return legal;
  if (step[0] === '>') return legal.filter((move) => squareName(move.to) === step.slice(1));
  const wanted = step.split('|');
  return legal.filter((move) => wanted.includes(toUci(move)));
}

/** Una jugada que cumple el primer paso y con la que se puede llegar al final, o nada si ya no se puede. */
export function wayOn(position: Position, [step, ...rest]: readonly string[]): Move | undefined {
  if (step === undefined) return undefined;
  const moves = matches(position, step);
  if (rest.length === 0) return moves[0];
  // El rival siempre hace la primera que le vale, así que solo hay que mirar esa.
  return (step === '~' ? moves.slice(0, 1) : moves).find((move) => wayOn(applyMove(position, move), rest));
}
