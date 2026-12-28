import type { Color, PieceType } from '../rules/index.ts';

/** Un final para practicar contra la máquina. */
export interface Ending {
  readonly id: string;
  readonly title: string;
  readonly goal: 'mate' | 'crown' | 'draw';
  readonly color: Color;
  /** Lo que se tiene además del rey. */
  readonly pieces: readonly PieceType[];
  /** Posiciones de partida, siempre con el turno de quien practica. */
  readonly starts: readonly string[];
  readonly how: string;
}

export const ENDINGS: readonly Ending[] = [
  { id: 'dos-torres', title: 'Mate con dos torres', goal: 'mate', color: 'w', pieces: ['r', 'r'],
    starts: ['8/8/8/4k3/8/8/8/RR4K1 w - - 0 1', '8/8/3k4/8/8/8/8/4K1RR w - - 0 1', '8/8/8/8/3k4/8/8/R3K2R w - - 0 1'],
    how: 'Una torre corta el paso en una fila y la otra da jaque en la siguiente. Si el rey se acerca, lleva la torre al otro lado.' },
  { id: 'dama', title: 'Mate con dama', goal: 'mate', color: 'w', pieces: ['q'],
    starts: ['8/8/8/4k3/8/8/8/3QK3 w - - 0 1', '8/8/3k4/8/8/8/8/KQ6 w - - 0 1', '8/8/8/8/4k3/8/8/K5Q1 w - - 0 1'],
    how: 'Encierra al rey con la dama a salto de caballo hasta la banda y acerca el tuyo. Antes de cada jugada, comprueba que le queda alguna casilla: si no, es ahogado.' },
  { id: 'torre', title: 'Mate con torre', goal: 'mate', color: 'w', pieces: ['r'],
    starts: ['8/8/8/4k3/8/8/8/4K2R w - - 0 1', '8/8/8/3k4/8/8/8/R3K3 w - - 0 1', '8/8/3k4/8/8/8/8/R6K w - - 0 1'],
    how: 'La torre reduce el rectángulo del rey y el tuyo la acompaña. Cuando los reyes quedan frente a frente, un jaque de lado lo hace retroceder.' },
  { id: 'peon', title: 'Coronar un peón', goal: 'crown', color: 'w', pieces: ['p'],
    starts: ['8/4k3/8/4K3/8/8/4P3/8 w - - 0 1', '3k4/8/3K4/3P4/8/8/8/8 w - - 0 1', '8/8/2k5/8/2K5/8/2P5/8 w - - 0 1'],
    how: 'El rey va por delante del peón. Busca la oposición, que es dejar los reyes frente a frente con una casilla en medio cuando le toca mover al otro.' },
  { id: 'tablas', title: 'Aguantar contra un peón', goal: 'draw', color: 'b', pieces: [],
    starts: ['4k3/8/8/4K3/4P3/8/8/8 b - - 0 1', '8/3k4/8/3P4/3K4/8/8/8 b - - 0 1', '8/8/5k2/8/4PK2/8/8/8 b - - 0 1'],
    how: 'Ponte delante del peón y, si tienes que retroceder, hazlo en línea recta. Así, cuando el otro rey avance, podrás ponerte enfrente.' },
];
