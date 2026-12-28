import type { Content, CourseLesson, Demo, Task } from './course.ts';
import { full } from './basics.ts';
import positions from './positions.ts';

/** Las posiciones de cada lección, y las de cada examen con la clave «capítulo-x». */
const pools = new Map<string, Omit<Task, 'say'>[]>();
for (const row of positions.split('\n')) {
  const [key = '', , fen = '', moves = ''] = row.split('\t');
  pools.set(key, [...(pools.get(key) ?? []), { fen, steps: moves.split(' ') }]);
}
const lesson = (name: string, say: string, fen: string, scenes: Demo['scenes']) => (key: string): CourseLesson =>
  ({ name, demo: { fen: full(fen), scenes }, tasks: pools.get(key)!.map((one) => ({ ...one, say })) });
const chapter = (id: string, ...lessons: readonly ((key: string) => CourseLesson)[]): Content => ({
  id, lessons: lessons.map((one, i) => one(`${id}-${i + 1}`)), exam: pools.get(`${id}-x`)!.map((one) => ({ ...one, say: 'Encuentra la mejor jugada.' })),
});

/** La columna de táctica, de la segunda fila a la octava. Las jugadas de las demostraciones están comprobadas con Stockfish. */
export const TACTICS: readonly Content[] = [
  chapter('sueltas',
    lesson('Lo que nadie defiende', 'Hay una figura sin defensa. Captúrala.', 'r5k1/5ppp/8/3n4/8/7P/3R1PP1/6K1', [
      ['Antes de cada jugada, mira qué figuras del rival no defiende nadie. Aquí, el caballo.', '', 'd5'],
      ['Se captura y no hay respuesta. Así se deciden muchas partidas.', 'd2d5'],
    ]),
    lesson('Contar', 'Atacas más veces de las que defienden. Captura.', '3r2k1/5ppp/8/3n4/8/1B6/3R1PPP/6K1', [
      ['El caballo está defendido una vez, pero tú lo atacas dos: con el alfil y con la torre.', '', 'b3 d2'],
      ['Si atacas más veces, puedes capturar. Empieza por la figura que menos vale.', 'b3d5 d8d5 d2d5'],
      ['Has ganado un caballo y una torre a cambio de un alfil.'],
    ]),
    lesson('Atrapar una figura', 'Una figura del rival no tiene escapatoria. Ve a por ella.', '6k1/5ppp/8/8/8/3N4/bPP2PPP/2K5', [
      ['Una figura también se gana quitándole las casillas. Este alfil se ha metido en la boca del lobo.', 'b2b3', 'a2'],
      ['Ya no puede volver. El rey se acerca y lo captura.', 'g8f8 c1b2 f8e7 b2a2'],
    ])),
  chapter('doble',
    lesson('Con el caballo', 'Ataca dos cosas a la vez con el caballo.', 'r3k3/5ppp/8/3N4/8/8/5PPP/1R4K1', [
      ['Un ataque doble amenaza dos cosas a la vez. El rival solo puede salvar una.', 'd5c7', 'e8 a8'],
      ['El rey tiene que apartarse y la torre cae.', 'e8d7 c7a8'],
    ]),
    lesson('Con el peón', 'Ataca dos figuras a la vez con un peón.', '6k1/5ppp/2n1b3/8/3P4/8/5PPP/3R2K1', [
      ['El peón vale tan poco que cualquier figura que ataque tiene que irse. Aquí ataca dos.', 'd4d5', 'c6 e6'],
      ['Una se salva y la otra no.', 'c6e5 d5e6'],
    ]),
    lesson('Con la dama', 'Ataca dos cosas a la vez con la dama.', 'r7/5ppk/7p/8/8/8/4QPPP/6K1', [
      ['La dama ataca en ocho direcciones. Busca un jaque que toque además algo sin defensa.', 'e2e4', 'h7 a8'],
      ['El rival tiene que atender al jaque y pierde la torre.', 'g7g6 e4a8'],
    ]),
    lesson('Con las demás', 'Ataca dos cosas a la vez.', '6k1/5p1p/1b5n/8/8/8/5PPP/3R2K1', [
      ['Torres, alfiles y hasta el rey pueden atacar dos figuras a la vez.', 'd1d6', 'b6 h6'],
      ['El rival salva una y tú te llevas la otra.', 'g8g7 d6b6'],
    ])),
  chapter('clavada',
    lesson('Clavar', 'Clava una figura del rival.', 'r2qkb1r/ppp2ppp/2n2n2/3p1b2/3P4/2N2N2/PPP2PPP/R1BQKB1R w KQkq', [
      ['El alfil apunta al caballo y detrás está el rey. Es una clavada absoluta: el caballo no puede moverse.', 'f1b5', 'c6 e8'],
      ['Ahora, detrás está la dama. Es una clavada relativa: moverlo es legal, pero cuesta la dama.', 'a8c8 c1g5', 'f6 d8'],
    ]),
    lesson('Atacar lo clavado', 'Una figura del rival está clavada. Atácala otra vez.', '4k3/5ppp/8/4n3/8/8/5PPP/4R1K1', [
      ['Una figura clavada no puede huir. Atácala otra vez, mejor con un peón.', 'f2f4', 'e5'],
      ['Aunque la defiendan, cambias un peón por un caballo.', 'f7f6 f4e5'],
    ]),
    lesson('Lo clavado no defiende', 'Parece defendido, pero su defensor está clavado. Aprovéchalo.', '6k1/5pp1/7n/8/8/6Q1/5PPP/2B3K1', [
      ['Parece que el peón de g7 defiende al caballo. Pero la dama lo clava contra su rey.', '', 'g7 h6'],
      ['No puede capturar: el caballo era gratis.', 'c1h6'],
    ]),
    lesson('Salir de una clavada', 'Una de tus figuras está clavada. Libérala ganando algo.', '4k3/pp3ppp/8/8/1b1P4/2N5/PP3PPP/2B1K3', [
      ['Aquí el clavado eres tú. Puedes tapar: con el alfil detrás, el caballo vuelve a ser libre.', 'c1d2', 'c3 d2'],
      ['O molestar al alfil para que decida. También sirve apartar al rey o a la dama.', 'a7a6 a2a3'],
    ]),
    lesson('Cuando no funciona', 'Tu caballo está clavado contra la dama, pero puede moverse. Demuéstralo.', 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq', [
      ['El caballo de f3 está clavado contra la dama. Pero la clavada es relativa…', '', 'g4 f3 d1'],
      ['… así que puede moverse, si a cambio hay algo mejor que una dama.', 'f3e5 g4d1'],
      ['Y lo hay.', 'c4f7 e8e7 c3d5'],
    ])),
  chapter('enfilada',
    lesson('Contra el rey', 'Da un jaque que descubra lo que hay detrás del rey.', '7r/5p1p/5k2/8/8/8/5PPP/2B3K1', [
      ['La enfilada es una clavada al revés: delante está lo que más vale y tiene que apartarse.', 'c1b2', 'f6 h8'],
      ['Se va el rey y cae lo que había detrás.', 'f6e7 b2h8'],
    ]),
    lesson('Contra la dama', 'Ataca una figura valiosa que tapa a otra.', 'r5k1/p4ppp/8/3q4/8/6QP/4BPP1/6K1', [
      ['También sirve contra la dama: si se aparta, deja la torre a la vista.', 'e2f3', 'd5 a8'],
      ['Puede defenderla, pero aun así ganas una torre por un alfil.', 'd5d8 f3a8 d8a8'],
    ]),
    lesson('Rayos X', 'Una de tus figuras ataca a través de otra. Aprovéchalo.', '3r2k1/5ppp/8/8/3q3Q/8/5PPP/3R2K1', [
      ['Tu torre apunta a d8 a través de la dama negra. Cuando la dama se mueva, estará allí.', '', 'd1 d4 d8'],
      ['Por eso puedes entregar la tuya.', 'h4d8 d4d8 d1d8'],
    ])),
  chapter('descubierta',
    lesson('Ataque a la descubierta', 'Mueve una figura para que ataque la que está detrás.', '4q1k1/5ppp/8/8/4B3/8/5PPP/4R1K1', [
      ['Al apartarse el alfil, la torre ataca a la dama. Y como lo hace con jaque, no da tiempo a salvarla.', 'e4h7', 'e1 e8'],
      ['El alfil se entrega a cambio de la dama.', 'g8h7 e1e8'],
    ]),
    lesson('Jaque a la descubierta', 'Da jaque con la figura de atrás y aprovecha la de delante.', '4k3/pp3ppp/1q6/4N3/8/8/PP3PPP/4R1K1', [
      ['Si quien da jaque es la figura de atrás, la de delante puede ir adonde quiera.', 'e5c4', 'e1 b6'],
      ['El rey se aparta y el caballo captura la dama.', 'e8f8 c4b6'],
    ]),
    lesson('Jaque doble', 'Hay un jaque doble. Encuéntralo.', 'rnb1kb1r/pp3ppp/2p5/4q3/4n3/3Q4/PPPB1PPP/2KR1BNR w kq', [
      ['Con dos jaques a la vez no se puede tapar ni capturar: el rey tiene que moverse. Primero hay que atraerlo.', 'd3d8 e8d8'],
      ['Dan jaque el alfil y la torre.', 'd2g5', 'd1 g5'],
      ['Y vaya donde vaya, es mate.', 'd8c7 g5d8'],
    ])),
  chapter('defensor',
    lesson('Capturar al defensor', 'Captura la figura que defiende y después lo que defendía.', '6k1/5ppp/5n2/3b2B1/8/8/5PPP/3R2K1', [
      ['Al alfil de d5 solo lo defiende el caballo. ¿Y si el caballo desaparece?', '', 'f6 d5'],
      ['Primero cae el defensor y después lo que defendía.', 'g5f6 g7f6 d1d5'],
    ]),
    lesson('Desviar', 'Obliga al defensor a abandonar su sitio.', 'rnbqkb1r/ppp1pppp/8/8/2B5/2N5/PPP2PPP/R1BQK1NR w KQkq', [
      ['A la dama negra solo la defiende su rey. Hay que sacarlo de ahí.', 'c4f7', 'e8 d8'],
      ['Si captura, deja de defenderla.', 'e8f7 d1d8'],
    ]),
    lesson('Atraer', 'Entrega algo para llevar una figura a una mala casilla.', 'r6k/6pp/7N/8/8/1Q6/5PPP/6K1', [
      ['El rey negro casi no tiene sitio. Le quitaremos el que queda con su propia torre.', 'b3g8', 'g8'],
      ['El rey no puede capturar: lo impide el caballo. La torre tiene que hacerlo y lo encierra.', 'a8g8 h6f7'],
    ])),
  chapter('combinar',
    lesson('La jugada intermedia', 'Antes de lo evidente, hay algo mejor.', '5rk1/4bppp/2N5/8/8/8/5PPP/3q1RK1', [
      ['Acaban de capturar tu dama. Lo evidente es recuperarla enseguida.', '', 'd1'],
      ['Pero no se escapa: antes hay un jaque que gana además el alfil.', 'c6e7 g8h8 f1d1'],
    ]),
    lesson('Despejar', 'Una de tus figuras estorba a otra. Quítala ganando tiempo.', 'r2q1rk1/4b1p1/6P1/8/8/8/6P1/3QK2R', [
      ['A la dama le vendría muy bien la columna h, pero está la torre. Se quita de en medio con jaque.', 'h1h8 g8h8', 'h1'],
      ['Camino libre.', 'd1h5 h8g8 h5h7'],
    ]),
    lesson('La jugada tranquila', 'La mejor jugada no es jaque ni captura.', 'r4rk1/5p1p/5Pp1/8/8/7P/3Q1PP1/6K1', [
      ['No todo son jaques y capturas. A veces basta con una amenaza que no se puede parar.', 'd2h6', 'g7'],
      ['Haga lo que haga, el mate en g7 llega.', 'f8e8 h6g7'],
    ]),
    lesson('Todo junto', 'Es larga y mezcla varias ideas. Calcula hasta el final antes de mover.', 'r4rk1/5Npp/8/8/2Q5/7P/5PP1/6K1', [
      ['Las combinaciones largas encadenan ideas que ya conoces. Primero, un jaque doble.', 'f7h6 g8h8', 'c4 f7'],
      ['Después, atraer la torre para encerrar al rey: es el mate de la coz.', 'c4g8 f8g8 h6f7'],
    ])),
];
