import { chapter, lesson } from './build.ts';
import type { Content } from './course.ts';

/** La columna de ataque. Las jugadas de las demostraciones están comprobadas con Stockfish. */
export const ATTACK: readonly Content[] = [
  chapter('f7',
    lesson('El punto débil', 'Aprovecha la debilidad que hay junto al rey.', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq', [
      ['Al empezar, a f7 solo lo defiende el rey. En el lado blanco pasa lo mismo con f2.', '', 'f7'],
      ['Si dos figuras apuntan ahí y nadie lo ve, la partida se acaba.', 'h5f7'],
    ]),
    lesson('Entrar a la fuerza', 'Entrega una figura en ese punto y sigue el ataque.', 'r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq', [
      ['A veces compensa entregar una figura para sacar al rey.', 'g5f7 e8f7'],
      ['La dama entra con jaque y ataca además al caballo de d5. El rey tiene que salir a defenderlo.', 'd1f3 f7e6', 'e6 d5'],
      ['Y cada figura que sale trae otra amenaza.', 'b1c3'],
    ])),
  chapter('lineas',
    lesson('Abrir con un peón', 'Usa un peón para abrir el camino hacia el rey.', 'r4rk1/pp3p2/2p3p1/8/7P/8/PPP2PP1/2KR3R', [
      ['Las torres necesitan columnas abiertas. Un peón que choca con los del enroque las abre.', 'h4h5', 'h5 g6'],
      ['Se cambia, y la columna es tuya.', 'g8g7 h5g6 f7g6'],
    ]),
    lesson('Ocupar la línea', 'Lleva una figura pesada a la línea abierta.', '5rk1/5pp1/8/8/2B5/3Q4/1P3PP1/1K1R4', [
      ['La columna h está abierta y lleva directa al rey.', 'd1h1', 'h7'],
      ['Con la dama y la torre apuntando a h7, el rey no aguanta.', 'g7g6 d3h3'],
    ]),
    lesson('El rey en el centro', 'Su rey no se ha enrocado. Atácalo.', 'rn1qkb1r/ppp2ppp/5n2/3p1b2/8/5N2/PPPPBPPP/R1BQR1K1 w kq', [
      ['Su rey sigue en el centro y la columna está abierta.', '', 'e1 e8'],
      ['Jaque doble, y no hay adónde ir. Por eso conviene enrocar pronto.', 'e2b5'],
    ])),
  chapter('enroque-ataque',
    lesson('Traer figuras', 'Prepara el ataque: acerca una figura con una amenaza.', 'r2q1rk1/pp3ppp/2p5/8/8/3B4/PP3PPP/3QR1K1', [
      ['Para atacar un enroque hacen falta más figuras que defensores. A la torre le sirve la tercera fila.', 'e1e3', 'e3 h3'],
      ['Desde ahí pasa al otro lado y se suma al ataque.', 'g7g6 e3h3'],
    ]),
    lesson('Dama y alfil', 'La dama y el alfil apuntan al mismo sitio. Remata.', 'r1b2rk1/pp3ppp/4p3/7Q/8/3B4/5PPP/R5K1', [
      ['El alfil defiende a la dama desde lejos.', '', 'd3 h5 h7'],
      ['Contra un rey enrocado, es el mate más frecuente.', 'h5h7'],
    ]),
    lesson('Quitar al defensor', 'Elimina al que protege el enroque.', 'r4rk1/pp2bppp/4pn2/6BQ/8/3B4/PP3PPP/R4RK1', [
      ['El caballo de f6 defiende h7. Suele ser el mejor defensor del enroque.', '', 'f6 h7'],
      ['Sin él, no hay quien pare el mate.', 'g5f6 e7f6 h5h7'],
    ])),
  chapter('h7',
    lesson('El alfil', 'Entrega el alfil junto al rey y sigue con jaques.', 'rnbq1rk1/ppp1nppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ', [
      ['El alfil se entrega para sacar al rey de su casa.', 'd3h7 g8h7'],
      ['El caballo da jaque y abre paso a la dama.', 'f3g5 h7g8 d1h5', 'g5 h5 h7'],
      ['Hacen falta las tres figuras: alfil, caballo y dama. Si falta una, no suele funcionar.'],
    ]),
    lesson('La dama o la torre', 'Entrega una figura pesada para abrir la columna del rey.', 'r4r1k/pp4pp/8/5P2/2B4Q/3R4/5PPP/6K1', [
      ['El alfil vigila g8 y el peón, g6. Al rey solo le falta estar en h7.', '', 'g8 g6'],
      ['Se le obliga a ir.', 'h4h7 h8h7 d3h3'],
    ])),
  chapter('opuestos',
    lesson('Lanzar los peones', 'Los reyes están en lados distintos. Abre su enroque con un peón.', 'r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR1B1R', [
      ['Cada rey está en un lado. Tus peones de ese flanco pueden atacar sin destapar a tu rey.', 'h2h4', 'g8 c1'],
      ['Es una carrera: cada jugada tiene que acercarte.', 'c6d4 e3d4 c8e6 h4h5'],
    ]),
    lesson('Llegar antes', 'Es una carrera. Entra tú primero.', '2kr4/ppp3pp/8/8/5B2/1Q6/5PPP/1R4K1', [
      ['Con enroques opuestos gana quien da el primer golpe.', 'b3b7 c8d7', 'b7'],
      ['Mientras haya jaques, el rival no puede atacar.', 'b7c7 d7e6'],
    ])),
  chapter('romper',
    lesson('En g7', 'Entrega una figura en g7, o en g2.', 'r4rk1/ppp2ppp/8/7Q/8/6R1/1B3PPP/6K1', [
      ['La torre y el alfil apuntan al mismo peón.', '', 'g3 b2 g7'],
      ['Se captura, y el rey no puede recuperar.', 'g3g7 g8h8 h5h7'],
    ]),
    lesson('En la tercera fila', 'Entrega una figura contra los peones que se han movido.', 'r4rk1/pp3pp1/7p/8/8/3BB3/3Q1PPP/6K1', [
      ['Un peón del enroque que avanza deja algo a lo que agarrarse.', '', 'h6'],
      ['El alfil se entrega, y la dama entra con el otro alfil detrás.', 'e3h6 g7h6 d2h6', 'd3 h7'],
    ]),
    lesson('Con el caballo', 'Entrega el caballo para abrir el enroque.', 'r4rk1/pp3p1p/6p1/8/3N4/7Q/1B3PPP/6K1', [
      ['El caballo se mete en la boca del lobo y abre la diagonal del alfil.', 'd4f5 g6f5', 'f5 b2'],
      ['Al capturarlo se abre también la columna.', 'h3g3', 'g8'],
    ])),
  chapter('intuir',
    lesson('A cambio de ataque', 'Entrega material para atacar al rey. No hace falta que sea mate.', 'r1bq1b1r/ppp3pp/2n1k3/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R w KQ', [
      ['Has entregado un caballo. ¿Qué tienes a cambio? Su rey, en medio del tablero.', '', 'e6'],
      ['Si no ves el final, pregúntate si todas tus figuras pueden sumarse.', 'b1c3 c6b4 e1g1'],
    ]),
    lesson('A cambio de actividad', 'Entrega material con una jugada tranquila.', '3r2k1/1p3ppp/1Pn5/P7/8/7P/5PP1/2R3K1', [
      ['Aquí no se ataca al rey. Se entrega una torre por un caballo para que corran los peones.', 'c1c6 b7c6', 'a5 b6'],
      ['Lo que cuenta no es lo que has dado, sino lo que hace lo que te queda.', 'b6b7 g8f8 a5a6'],
    ])),
];
