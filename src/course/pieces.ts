import { chapter, lesson } from './build.ts';
import type { Content } from './course.ts';

/** La columna de figuras. Las jugadas de las demostraciones están comprobadas con Stockfish. */
export const PIECES: readonly Content[] = [
  chapter('valor',
    lesson('Buenos cambios', 'Cambia algo que vale poco por algo que vale más.', 'r3r1k1/5ppp/3N4/8/8/7P/5PP1/6K1', [
      ['Peón, 1. Caballo y alfil, 3. Torre, 5. Dama, 9. Son una guía, no una ley.', '', 'd6 e8'],
      ['Aquí das 3 y te llevas 5, aunque recuperen.', 'd6e8 a8e8'],
    ]),
    lesson('Salir con amenaza', 'Saca una figura atacando algo.', 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq', [
      ['La mejor manera de sacar una figura es atacando: el rival pierde una jugada.', 'b1c3', 'd5'],
      ['La dama se va y tú sigues sacando figuras.', 'd5a5 d2d4'],
    ]),
    lesson('Damas con prisa', 'Su dama ha salido pronto. Castígala.', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq', [
      ['La dama ha salido demasiado pronto. Las negras la atacan…', 'g7g6 h5f3', 'h5'],
      ['… y cada ataque saca además una figura.', 'g8f6'],
    ])),
  chapter('columnas',
    lesson('Ocupar la columna', 'Lleva la torre a la columna abierta.', 'r4rk1/pp3ppp/8/8/8/8/PP3PPP/R4RK1', [
      ['Una columna sin peones es una autopista para las torres. Quien llega antes manda.', 'f1d1', 'd1'],
      ['Desde ahí se entra en el campo contrario.', 'f8e8 d1d7'],
    ]),
    lesson('La séptima fila', 'Mete la torre en la séptima fila.', '2r3k1/pp3ppp/8/8/8/7P/PP3PP1/3R2K1', [
      ['En la séptima están los peones que no se han movido, y a su espalda, el rey.', 'd1d7', 'b7 a7 f7'],
      ['Siempre hay algo que atacar.', 'b7b5 d7a7'],
    ]),
    lesson('Doblar', 'Pon dos figuras pesadas en la misma columna.', 'r4rk1/1p3ppp/p7/8/8/7P/PP1R1PP1/R5K1', [
      ['Dos torres en la misma columna se defienden la una a la otra.', 'a1d1', 'd1 d2'],
      ['La de delante entra sin miedo.', 'h7h6 d2d7'],
    ])),
  chapter('alfiles',
    lesson('El bueno', 'Tu alfil no tropieza con tus peones. Úsalo.', '6k1/1p3ppp/p1p5/3p4/3P4/2PB4/PP3PPP/6K1', [
      ['Tus peones del centro están en casillas oscuras, y el alfil va por las claras. No se estorban.', '', 'd3 d4 c3'],
      ['Por eso tiene el camino libre.', 'd3f5 g8f8 f5c8'],
    ]),
    lesson('El malo', 'Su alfil está encerrado por sus propios peones. Aprovéchalo.', '6k1/1b6/p1p1p1p1/3pN2p/3P4/8/PP3PPP/6K1', [
      ['Sus peones están en el mismo color que su alfil: le cierran el paso.', '', 'b7 c6 d5'],
      ['Además, nadie vigila las casillas del otro color. El caballo se pasea por ellas.', 'e5g6'],
    ])),
  chapter('puestos',
    lesson('Plantar un caballo', 'Lleva el caballo a una casilla de la que no puedan echarlo.', '2r2rk1/pp3ppp/3p4/2p1p3/2P1P3/2N5/PP3PPP/2R2RK1', [
      ['Un puesto avanzado es una casilla que defiende un peón tuyo y que ningún peón contrario puede atacar.', '', 'd5'],
      ['Ahí un caballo vale casi como una torre.', 'c3d5'],
    ]),
    lesson('Golpear desde ahí', 'Tu caballo está bien puesto. Aprovéchalo.', '2r2rk1/1p1q1ppp/p2p4/2pNp3/2P1P3/8/PP3PPP/2R2RK1', [
      ['Desde el centro, el caballo llega a casi todo.', '', 'd5'],
      ['Un salto y ataca a la dama y a la torre.', 'd5b6 d7c7 b6c8', 'd7 c8'],
    ])),
  chapter('pareja',
    lesson('Uno por cada color', 'Tienes los dos alfiles. Mueve uno.', 'r4rk1/pp3ppp/2n2n2/8/8/1B6/PPP2PPP/R1B2RK1', [
      ['Un alfil solo ve la mitad del tablero. Los dos juntos lo ven entero.', '', 'b3 c1'],
      ['Necesitan diagonales abiertas: con pocos peones en el centro mandan mucho.', 'c1f4'],
    ]),
    lesson('Trabajando juntos', 'Usa los dos alfiles, uno detrás de otro.', '8/8/8/3k4/8/8/8/2B1KB2', [
      ['Puestos uno al lado del otro levantan una pared.', 'f1d3 d5e5 c1e3', 'd3 e3'],
      ['El rey no puede cruzarla. Por eso dos alfiles solos dan mate, y dos caballos no lo pueden forzar.', 'e5d5'],
    ])),
  chapter('cooperar',
    lesson('Dama y caballo', 'Combina la dama y el caballo.', '4r1k1/5ppp/8/6N1/8/3Q4/5PPP/6K1', [
      ['El caballo hace justo lo que la dama no puede. Por eso se llevan tan bien.', '', 'g5 d3 h7'],
      ['Uno defiende y la otra entra.', 'd3h7 g8f8 h7h8 f8e7 h8g7'],
    ]),
    lesson('Torre y alfil', 'Combina la torre y el alfil.', '5k2/5p1p/8/8/8/2B5/5PPP/3R2K1', [
      ['El alfil le quita al rey las casillas de escape.', 'c3f6', 'e7 g7'],
      ['Y la torre remata en la última fila.', 'h7h6 d1d8'],
    ]),
    lesson('Torre y caballo', 'Combina la torre y el caballo.', '2r3k1/R4ppp/8/3N4/8/8/5PPP/6K1', [
      ['El caballo puede saltar a e7 porque la torre lo defiende desde lejos.', '', 'a7 e7'],
      ['Jaque, y cae la torre.', 'd5e7 g8f8 e7c8'],
    ])),
  chapter('calidad',
    lesson('Por el ataque', 'Entrega una torre por una figura menor y ataca.', 'r4rk1/pp3ppp/5n2/8/8/3B1R1Q/6PP/6K1', [
      ['«Sacrificar la calidad» es dar una torre por un caballo o un alfil.', '', 'f3 f6'],
      ['Aquí el caballo es quien defiende al rey. Sin él, hay mate.', 'f3f6 g7f6 h3h7'],
    ]),
    lesson('Por la posición', 'Entrega una torre por una figura menor y mejora lo demás.', '6k1/P1p2pp1/1n5p/8/8/7P/4rPP1/1R4K1', [
      ['La torre vale más, pero el caballo es el único que vigila la casilla de coronación.', '', 'b6 a8'],
      ['Se cambia una por otro.', 'b1b6 c7b6'],
      ['Y ya nadie para al peón.', 'a7a8q'],
    ])),
];
