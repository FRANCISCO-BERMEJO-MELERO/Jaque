import { chapter, lesson } from './build.ts';
import type { Content } from './course.ts';

/** La columna de peones. Las jugadas de las demostraciones están comprobadas con Stockfish. */
export const PAWNS: readonly Content[] = [
  chapter('pasado',
    lesson('Empujar', 'Tu peón no tiene quien lo pare. Avánzalo.', '6k1/5ppp/8/1P6/8/8/5PPP/6K1', [
      ['Un peón pasado no tiene peones contrarios delante ni en las columnas de al lado.', '', 'b5'],
      ['Cada paso obliga más al rival. Aquí, el rey no llega.', 'b5b6 g8f8 b6b7'],
    ]),
    lesson('Abrirle camino', 'Ayuda a tu peón a coronar.', '2r3k1/P4ppp/8/8/8/8/5PPP/1R4K1', [
      ['La torre negra vigila la casilla en la que corona el peón.', '', 'c8 a8'],
      ['Se le corta el paso. Si captura, el peón corona capturando.', 'b1b8 c8b8 a7b8q'],
    ]),
    lesson('Bloquearlo', 'Frena el peón pasado del rival: ponte delante.', '6k1/5ppp/8/2p5/3p4/8/4NPPP/6K1', [
      ['Un peón pasado se para poniéndole algo delante. Lo mejor, un caballo.', 'e2c1 g8f8 c1d3', 'd3'],
      ['No lo deja avanzar, y desde ahí ataca al otro.', '', 'd3 c5'],
    ])),
  chapter('doblados',
    lesson('Son débiles', 'Sus peones doblados no se defienden entre sí. Ve a por ellos.', '6k1/5ppp/2p5/2p5/8/8/5PPP/2R3K1', [
      ['Dos peones en la misma columna no pueden defenderse el uno al otro.', '', 'c5 c6'],
      ['Primero cae uno y después el otro.', 'c1c5 g8f8 c5c6'],
    ]),
    lesson('Crearlos', 'Captura para que tenga que recuperar con un peón y estropee sus peones.', 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq', [
      ['Al recuperar con un peón, dos quedan en la misma columna.', 'b5c6 d7c6', 'c6 c7'],
      ['A cambio, el rival conserva sus dos alfiles. No siempre compensa: hay que mirarlo cada vez.'],
    ])),
  chapter('aislado',
    lesson('Atacarlo', 'Ese peón no tiene vecinos que lo defiendan. Atácalo.', '3r2k1/pp3ppp/5n2/3p4/8/2N5/PP3PPP/3R2K1', [
      ['El peón de d5 no tiene peones al lado: solo pueden defenderlo las figuras.', '', 'd5'],
      ['Se ataca más veces de las que lo defienden, y el rival acaba atado.', 'd1d4 g8f8 g1f1'],
    ]),
    lesson('Ocupar lo de delante', 'Pon una figura delante de su peón aislado.', '3r2k1/pp3ppp/2n5/3p4/8/5N2/PP3PPP/3R2K1', [
      ['Ningún peón puede echar a quien se ponga delante de un peón aislado.', 'f3d4', 'd4 d5'],
      ['El caballo está seguro, y el peón ya no puede avanzar.'],
    ])),
  chapter('retrasado',
    lesson('El que se quedó atrás', 'Un peón se ha quedado atrás. Aprovéchalo.', '3rr1k1/5ppp/3p4/2p1p3/2P1P3/8/3R1PPP/3R2K1', [
      ['Los vecinos del peón de d6 ya han avanzado y no pueden defenderlo. Él tampoco puede avanzar.', '', 'd6 d5'],
      ['Con dos torres en la columna, cae.', 'd2d6 d8d6 d1d6'],
    ]),
    lesson('La casilla de delante', 'Ocupa la casilla que hay delante de su peón retrasado.', '3r2k1/5ppp/3p1b2/2p1p3/2P1P3/2N5/5PPP/3R2K1', [
      ['Lo mejor no es el peón, sino la casilla de delante: ningún peón la defiende.', 'c3d5', 'd5 d6'],
      ['Desde ahí el caballo manda en todo el tablero.'],
    ])),
  chapter('cadenas',
    lesson('Atacar la base', 'Ataca el peón que sostiene a los demás.', 'rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq', [
      ['El peón de d4 sostiene al de e5. Es la base de la cadena.', '', 'd4 e5'],
      ['Las negras atacan la base: si cae, el otro se queda solo.', 'c7c5 c2c3 b8c6 g1f3 d8b6'],
    ]),
    lesson('Atacar la punta', 'Ataca con un peón la punta de la cadena.', 'r1bqkb1r/pp1n1ppp/2n1p3/3pP3/3P4/3B4/PP2NPPP/RNBQK2R b KQkq', [
      ['La otra forma es ir contra la punta.', 'f7f6', 'e5'],
      ['Al cambiarla se abren líneas para las figuras.', 'e5f6 d7f6'],
    ])),
  chapter('mayorias',
    lesson('Fabricar un pasado', 'Consigue un peón pasado.', '6k1/p4ppp/8/8/8/8/PP3PPP/6K1', [
      ['En el flanco de dama tienes dos peones contra uno. Eso acaba en un peón pasado.', '', 'a2 b2 a7'],
      ['Avanza primero el que no tiene a nadie enfrente.', 'b2b4 g8f8 a2a4'],
    ]),
    lesson('El pasado alejado', 'Usa tu peón pasado para alejar a su rey.', '8/5ppp/4k3/8/P7/4K3/5PPP/8', [
      ['El peón pasado está lejos de los demás. El rey negro tiene que ir a por él.', 'a4a5 e6d6 a5a6 d6c7', 'a6'],
      ['Mientras lo captura, tu rey llega al otro lado.', 'e3e4 c7b6 e4e5 b6a6 e5d6'],
    ])),
  chapter('rupturas',
    lesson('Entregar para pasar', 'Entrega un peón para que otro pase.', '7k/ppp5/8/PPP5/8/8/8/7K', [
      ['Tres contra tres, y parece que nadie pasa. Pero los tuyos están más avanzados.', 'b5b6 a7b6', 'b6'],
      ['Se entrega otro, y el tercero ya no tiene a nadie delante.', 'c5c6 b7c6 a5a6'],
    ]),
    lesson('Romper en el centro', 'Rompe el centro con un peón.', 'r2q1rk1/pp2bppp/4pn2/8/3P4/2N2N2/PP2QPPP/3RR1K1', [
      ['Si tus figuras están mejor puestas, conviene abrir la posición.', 'd4d5 e6d5', 'd5'],
      ['Al capturar, abren la columna en la que esperan tu dama y tu torre.', 'e2e7 d8e7 e1e7'],
    ])),
];
