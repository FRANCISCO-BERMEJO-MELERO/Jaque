import { chapter, lesson } from './build.ts';
import type { Content } from './course.ts';

/** La columna de mates. Las jugadas de las demostraciones están comprobadas con Stockfish. */
export const MATES: readonly Content[] = [
  chapter('pasillo',
    lesson('Sin salida', 'El rey está encerrado por sus peones. Da mate.', '6k1/5ppp/8/8/8/8/5PPP/3R2K1', [
      ['El rey está detrás de sus peones y no tiene por dónde salir.', '', 'g8'],
      ['Cualquier jaque en la última fila es mate.', 'd1d8'],
    ]),
    lesson('Echar al vigilante', 'Alguien vigila la última fila. Entra igualmente.', 'r5k1/5ppp/8/8/8/8/3Q1PPP/3R2K1', [
      ['Aquí una torre vigila la última fila.', '', 'a8 d8'],
      ['Da igual: entras dos veces, y ella solo puede capturar una.', 'd2d8 a8d8 d1d8'],
    ])),
  chapter('mate-dama',
    lesson('Con apoyo', 'Da mate con la dama pegada al rey.', '5rk1/5p1p/5PpQ/8/8/8/5PPP/6K1', [
      ['La dama da mate pegada al rey si alguien la defiende. Aquí, el peón de f6.', '', 'f6 g7'],
      ['El rey no puede capturarla ni escapar.', 'h6g7'],
    ]),
    lesson('Desde lejos', 'Da mate con la dama desde lejos.', 'k7/8/1K6/8/8/8/7Q/8', [
      ['Si el rey ya no tiene casillas, basta un jaque desde cualquier sitio.', '', 'a8'],
      ['La dama cubre toda la fila.', 'h2h8'],
    ]),
    lesson('Estorbado por los suyos', 'Al rey lo tapan sus propias figuras. Da mate.', '3rkr2/8/8/8/8/1Q6/5PPP/6K1', [
      ['Las torres le quitan al rey las casillas de los lados.', '', 'd8 f8'],
      ['La dama le quita las de delante. No hace falta que nadie la defienda.', 'b3e6'],
    ])),
  chapter('mate-torre',
    lesson('La escalera', 'Una figura cierra una línea. Da mate en la de al lado.', '7k/8/R7/1R6/8/8/8/6K1', [
      ['Una torre cierra la séptima fila…', 'a6a7 h8g8', 'a6 a7'],
      ['… y la otra da jaque en la octava.', 'b5b8'],
    ]),
    lesson('Con el caballo', 'Da mate con la torre y el caballo.', '7k/R7/5N2/8/8/8/5PPP/6K1', [
      ['El caballo de f6 defiende h7 y además le quita al rey la casilla g8.', '', 'f6 h7 g8'],
      ['Con la torre a su lado, es mate.', 'a7h7'],
    ]),
    lesson('En la columna', 'Lleva al rey a la banda y da mate con la torre.', '5r1k/4N1pp/8/3R4/8/7Q/5PPP/6K1', [
      ['El caballo de e7 vigila g8 y g6. Si el rey sale a h7, no podrá volver.', '', 'e7 g8 g6'],
      ['Se le obliga a salir entregando la dama.', 'h3h7 h8h7'],
      ['Y la torre cierra la columna.', 'd5h5'],
    ])),
  chapter('coz',
    lesson('El último salto', 'Al rey lo encierran sus propias figuras. Da mate con el caballo.', '6rk/6pp/8/6N1/8/8/5PPP/6K1', [
      ['El rey no tiene ni una casilla: se las tapan los suyos.', '', 'h8'],
      ['El caballo salta por encima, y ese jaque no se puede tapar.', 'g5f7'],
    ]),
    lesson('Encerrarlo tú', 'Obliga a sus figuras a encerrar al rey y remata.', '4r1k1/5Npp/8/8/2Q5/8/5PPP/6K1', [
      ['Primero, jaque doble: el rey tiene que irse al rincón.', 'f7h6 g8h8', 'c4 f7'],
      ['Después se entrega la dama para que la torre ocupe g8.', 'c4g8 e8g8'],
      ['Ya no queda ninguna casilla.', 'h6f7'],
    ])),
  chapter('mate-sacrificio',
    lesson('Atraer al rey', 'Entrega algo para llevar al rey a una mala casilla.', '5rk1/5pp1/6P1/8/8/3Q4/5PP1/4K2R', [
      ['Si la dama llegara a h7, sería mate, pero le falta un tiempo.', '', 'h7'],
      ['Se gana entregando la torre: el rey tiene que capturarla.', 'h1h8 g8h8'],
      ['Y la dama entra con jaque.', 'd3h3 h8g8 h3h7'],
    ]),
    lesson('Echar al guardián', 'Una figura impide el mate. Oblígala a irse.', '5qk1/5p1p/5PpQ/8/8/8/5PPP/4R1K1', [
      ['La dama negra evita el mate en g7.', '', 'f8 g7'],
      ['La torre la ataca y la clava: solo puede capturarla, y deja de vigilar.', 'e1e8 f8e8 h6g7'],
    ]),
    lesson('Entregarlo todo', 'Hay mate en tres si entregas material.', '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k', [
      ['Es el final de una partida de Morphy en la ópera de París. El caballo tapa la columna.', '', 'd7 d1'],
      ['Se le hace saltar con la dama, aunque cueste perderla.', 'b3b8 d7b8'],
      ['Con una torre y un alfil sobra.', 'd1d8'],
    ])),
  chapter('mate-nombre',
    lesson('De la ópera', 'Da mate con la torre, defendida por el alfil.', '4k2r/5ppp/8/6B1/8/8/5PPP/3R2K1', [
      ['El alfil defiende d8 y vigila e7.', '', 'g5 d8 e7'],
      ['La torre entra y el rey no puede ni capturar ni salir.', 'd1d8'],
    ]),
    lesson('De Boden', 'Da mate cruzando los alfiles.', '2kr4/3p4/p1p5/8/5B2/8/4BPPP/6K1', [
      ['Un alfil ya vigila las casillas oscuras de alrededor.', '', 'f4 c7 b8'],
      ['El otro da jaque por las claras. Entre los dos se cruzan.', 'e2a6'],
    ]),
    lesson('De Pillsbury', 'Da mate con la torre en la columna y el alfil en la diagonal.', '5rk1/5p1p/8/8/8/1P6/PB3P1P/3R3K', [
      ['El alfil vigila el rincón desde la otra punta del tablero.', '', 'b2 h8'],
      ['La torre da jaque por la columna abierta.', 'd1g1'],
    ]),
    lesson('El gancho', 'Torre, caballo y peón se defienden en cadena. Da mate.', 'R7/4kp2/5N2/4P3/8/8/5PPP/6K1', [
      ['El peón defiende al caballo, y el caballo defenderá a la torre.', '', 'e5 f6 e8'],
      ['Los tres juntos le quitan todas las casillas.', 'a8e8'],
    ])),
  chapter('mate-red',
    lesson('Sin prisa', 'La primera jugada no es jaque ni captura. Teje la red.', '7k/8/5K2/8/8/8/6R1/8', [
      ['Dar jaque enseguida deja escapar al rey. Primero hay que quitarle casillas.', 'f6f7', 'g8 g7'],
      ['Solo le queda una, y ahí le espera el mate.', 'h8h7 g2h2'],
    ]),
    lesson('Quitar casillas', 'Es mate en tres. Mira qué casillas le quedan al rey.', '7k/1b4pp/8/6N1/2Q5/8/5PPP/6K1', [
      ['Antes de cada jaque, mira adónde puede ir el rey. Aquí, solo a una casilla.', 'g5f7 h8g8', 'g8'],
      ['Jaque doble, y otra vez al rincón. El caballo ya vigila g8.', 'f7h6 g8h8', 'h6 g8'],
      ['No le queda nada.', 'c4g8'],
    ]),
    lesson('Hasta el final', 'Es largo. Calcula jaque a jaque hasta el mate.', '8/8/8/4k3/8/8/8/RR4K1', [
      ['En las redes largas se empuja al rey fila a fila.', 'a1a4 e5d5 b1b5 d5c6'],
      ['Si ataca a una figura, se aleja sin soltar la fila.', 'b5h5 c6b6 a4g4 b6c6'],
      ['Y se sigue hasta la banda.', 'g4g6 c6d7 h5h7 d7e8 g6g8'],
    ])),
];
