import { chapter, lesson } from './build.ts';
import type { Content } from './course.ts';

/** La columna de estrategia. Las jugadas de las demostraciones están comprobadas con Stockfish. */
export const STRATEGY: readonly Content[] = [
  chapter('centro',
    lesson('Con peones', 'Juega un peón en el centro.', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq', [
      ['El centro son estas cuatro casillas. Quien las domina llega antes a todas partes.', '', 'd4 e4 d5 e5'],
      ['Si te dejan, pon dos peones.', 'e2e4 a7a6 d2d4'],
    ]),
    lesson('Con figuras', 'Lleva una figura al centro.', '6k1/5ppp/8/8/8/1N6/5PPP/6K1', [
      ['Desde el borde, un caballo llega a pocas casillas. Desde el centro, a ocho.', 'b3d4', 'd4'],
      ['Con las demás figuras pasa lo mismo: en el centro hacen más.'],
    ])),
  chapter('debiles',
    lesson('El agujero', 'Mete una figura en una casilla que ya no defiende ningún peón.', 'r4rk1/pp3p1p/2p3p1/8/8/2N5/PP3PPP/R4RK1', [
      ['Los peones no vuelven atrás. Al avanzar el de g, la casilla f6 se quedó sin defensa.', '', 'f6 h6'],
      ['El caballo va hacia ella.', 'c3e4 f8d8 e4f6'],
    ]),
    lesson('Junto al rey', 'Entra por las casillas débiles que rodean al rey.', '5rk1/5p1p/6p1/8/8/2B5/3Q1PPP/6K1', [
      ['Falta el alfil que cuidaba las casillas oscuras. El tuyo las domina.', '', 'c3 f6 h6'],
      ['La dama entra y no hay quien la eche.', 'd2h6'],
    ])),
  chapter('espacio',
    lesson('Ganar terreno', 'Avanza un peón y echa a una figura.', 'rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq', [
      ['Un peón que avanza atacando gana sitio y tiempo.', 'e4e5 f6d5', 'f6'],
      ['Cada avance le deja menos casillas al rival.', 'c2c4 d5b6 d2d4'],
      ['Pero no hay que pasarse: los peones avanzados también hay que defenderlos.'],
    ]),
    lesson('Encerrar', 'Encierra una figura con un peón.', '6k1/pp3p1p/6p1/7b/8/7P/5PP1/R5K1', [
      ['Con poco espacio, las figuras se quedan sin casillas. Este alfil solo tiene una salida.', '', 'h5'],
      ['Se le cierra.', 'g2g4 f7f5 g4h5'],
    ])),
  chapter('peor',
    lesson('Despertarla', 'Pon a trabajar una figura que no hace nada.', 'r4rk1/pp3ppp/2n5/3p4/3P4/5N2/PP3PPP/R4RK1', [
      ['Si no sabes qué jugar, pregúntate qué figura tuya hace menos y mejórala.', '', 'a1'],
      ['La torre pasa de mirar a sus peones a tener una columna.', 'a1c1'],
    ]),
    lesson('El rey también juega', 'Activa a tu rey.', '6k1/5ppp/8/8/8/8/5PPP/6K1', [
      ['Con pocas figuras ya no hay peligro de mate, y el rey pasa a ser fuerte.', '', 'g1'],
      ['En los finales va al centro, y cuanto antes.', 'g1f1 g8f8 f1e2 f8e7 e2e3'],
    ])),
  chapter('plan',
    lesson('Elegir un objetivo', 'Busca un objetivo y ve a por él con calma.', '2r3k1/p4ppp/1p6/8/8/2N4P/PP3PP1/3R2K1', [
      ['Un plan empieza por un objetivo. Aquí, los peones del flanco de dama.', '', 'a7 b6'],
      ['Después, cada jugada tiene que acercarte.', 'd1d7 a7a5 d7b7'],
    ]),
    lesson('Paso a paso', 'Son varias jugadas tranquilas. Encuentra la primera.', 'r4rk1/1p3ppp/p2p4/4p3/4P3/5N2/PP3PPP/R4RK1', [
      ['¿Dónde estaría mejor este caballo? En d5, donde ningún peón puede echarlo.', '', 'f3 d5'],
      ['No hay prisa: busca el camino hasta allí.', 'f3d2 f8e8 d2c4 e8e6 c4e3 a8d8 e3d5'],
    ])),
  chapter('debilidades',
    lesson('Cambiar de lado', 'Lleva una figura de un lado al otro del tablero.', '1r6/p4pk1/8/7p/R7/7P/5PPK/8', [
      ['Una debilidad se puede defender. Dos, en lados distintos, ya cuesta más.', '', 'a7 h5'],
      ['La torre ataca las dos a la vez, y su defensa no llega a todo.', 'a4a5 b8b7 a5h5'],
    ]),
    lesson('Dos objetivos', 'Ataca dos peones a la vez con una jugada tranquila.', '2r3k1/1p3pp1/7p/8/8/7P/3Q1PP1/3R2K1', [
      ['Busca la casilla desde la que una figura mira a los dos lados.', 'd2d5', 'b7 f7'],
      ['El rival defiende, y sus figuras quedan atadas.', 'c8b8'],
    ])),
  chapter('profilaxis',
    lesson('¿Qué quiere el rival?', 'Averigua qué quiere hacer el rival y evítalo.', 'r4rk1/1p3ppp/p2p4/8/2N5/8/PP3PPP/R4RK1', [
      ['Antes de mover, pregúntate qué jugaría el rival si le tocara. Aquí, echar al caballo con el peón de b.', '', 'b7 b5'],
      ['Se evita antes de que pase.', 'a2a4'],
    ]),
    lesson('Dejarlo sin jugadas', 'Haz una jugada tras la que cualquier respuesta le perjudique.', '8/8/8/3p4/2kP1K2/8/8/8', [
      ['A veces lo peor que le puede pasar a alguien es que le toque mover.', 'f4e5', 'c4 d5'],
      ['El rey tiene que apartarse, y el peón cae. Se llama zugzwang.', 'c4b4 e5d5'],
    ])),
];
