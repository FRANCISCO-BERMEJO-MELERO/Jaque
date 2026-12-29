import type { Content, CourseLesson, Demo, Task } from './course.ts';

/** Las posiciones se escriben sin lo que sobra: por defecto juegan blancas, sin enroques ni capturas al paso. */
export function full(fen: string): string {
  const [board, turn = 'w', castling = '-', passed = '-'] = fen.split(' ');
  return [board, turn, castling, passed, 0, 1].join(' ');
}
type Tasks = readonly (readonly [say: string, fen: string, steps: string])[];
const taskOf = ([say, fen, steps]: Tasks[number]): Task => ({ say, fen: full(fen), steps: steps.split(' ') });
const lesson = (name: string, fen: string, scenes: Demo['scenes'], tasks: Tasks): CourseLesson => ({ name, demo: { fen: full(fen), scenes }, tasks: tasks.map(taskOf) });
const chapter = (id: string, lessons: readonly CourseLesson[], exam: Tasks): Content => ({ id, lessons, exam: exam.map(taskOf) });

const ALONE = 'Solo una figura está sin defensa. Captúrala.';
const ORDER = 'Captura los tres peones en tres jugadas. Ojo con el orden.';

/**
 * La primera fila. Los reyes están siempre, porque sin ellos no hay jugadas legales; el rival solo mueve el suyo.
 * Con un caballo o un alfil solos hay además un peón negro: sin él serían tablas y no se podría jugar.
 */
export const BASICS: readonly Content[] = [
  chapter('torre', [
    lesson('Cómo se mueve', '7k/8/8/8/3R4/8/8/7K', [
      ['La torre va en línea recta, cuantas casillas quiera.', 'd4d7 ~', 'd4'],
      ['Adelante, atrás y a los lados. Nunca en diagonal.', 'd7a7 ~ a7a3'],
    ], [
      ['Lleva la torre a d1.', '7k/8/8/8/3R4/8/8/7K', 'd4d1'],
      ['Lleva la torre a b5.', '7k/8/8/6R1/8/8/8/7K', 'g5b5'],
      ['Lleva la torre a e5 en dos jugadas.', '7k/8/8/8/8/8/1R6/7K', '* ~ >e5'],
      ['Lleva la torre a g6 en dos jugadas.', 'k7/8/8/8/8/2R5/8/K7', '* ~ >g6'],
      ['Lleva la torre a c7 en dos jugadas.', '7k/8/8/8/8/5R2/8/7K', '* ~ >c7'],
    ]),
    lesson('Capturar', '7k/8/3n4/3p4/8/8/3R4/7K', [
      ['Se captura ocupando la casilla de la otra figura. La torre no salta: el peón tapa al caballo.', '', 'd2 d5'],
      ['Primero cae el peón. Después, el camino está libre.', 'd2d5 ~ d5d6'],
    ], [
      ['Captura el alfil.', '7k/8/8/2b3R1/8/8/8/7K', 'xb'],
      ['Captura los dos peones, uno en cada jugada.', '7k/8/8/8/p5p1/8/8/R6K', 'x ~ x'],
      [ALONE, '4k3/3n4/8/8/b2R4/8/8/6K1', 'xb'],
      ['Captura los tres peones en tres jugadas.', '7k/8/8/p3p3/8/8/4p3/R6K', 'x ~ x ~ x'],
      [ALONE, '6k1/8/3p4/1R2n3/8/8/8/1b4K1', 'xb'],
    ]),
  ], [
    ['Lleva la torre a h6 en dos jugadas.', 'k7/8/8/8/2R5/8/8/K7', '* ~ >h6'],
    ['Captura los tres peones en tres jugadas.', '7k/8/1p4p1/8/8/6p1/8/1R5K', 'x ~ x ~ x'],
    [ALONE, '6k1/5p2/6n1/8/8/8/6R1/K5b1', 'xb'],
    [ORDER, '7k/8/p7/8/p2R1p2/8/8/7K', 'x ~ x ~ x'],
  ]),
  chapter('caballo', [
    lesson('Cómo salta', '7k/7p/8/8/3N4/8/8/7K', [
      ['El caballo salta en L: dos casillas rectas y una a un lado.', 'd4f5 ~', 'd4 f5'],
      ['En cada salto cambia de color: de clara a oscura y de oscura a clara.', 'f5e3 ~ e3c4'],
    ], [
      ['Lleva el caballo a e6.', '7k/7p/8/8/3N4/8/8/7K', 'd4e6'],
      ['Lleva el caballo a b3.', '7k/7p/8/8/3N4/8/8/7K', 'd4b3'],
      ['Lleva el caballo a d5 en dos saltos.', '7k/7p/8/8/8/8/8/1N5K', '* ~ >d5'],
      ['Lleva el caballo a e5 en dos saltos.', '7k/7p/8/8/8/8/8/K5N1', '* ~ >e5'],
      ['Lleva el caballo a f1 en dos saltos.', 'k7/7p/8/7K/8/8/8/1N6', '* ~ >f1'],
    ]),
    lesson('Por encima de todos', '7k/8/8/8/2ppp3/2pNp3/2ppp3/7K', [
      ['Es la única figura que salta por encima de las demás. Aquí parece encerrado.', '', 'd3'],
      ['Y sale igual. Solo captura donde cae, no lo que salta.', 'd3f4'],
    ], [
      ['Captura el alfil.', '7k/8/5b2/8/4N3/8/8/7K', 'xb'],
      ['Captura la dama.', '6k1/5ppp/8/3q4/3pp3/2N1p3/8/K7', 'xq'],
      ['Captura los dos peones en dos saltos.', '7k/8/8/8/4p3/2p5/8/1N5K', 'x ~ x'],
      ['Captura los tres peones en tres saltos.', '7k/8/8/6p1/4p3/2p5/8/1N5K', 'x ~ x ~ x'],
      [ALONE, '6k1/3p4/2r5/8/3N4/1b6/8/7K', 'xb'],
    ]),
  ], [
    ['Lleva el caballo a g5 en dos saltos.', '7k/7p/8/8/8/8/8/K5N1', '* ~ >g5'],
    ['Captura los tres peones en tres saltos.', '7k/8/2p5/p7/1p6/8/2N5/7K', 'x ~ x ~ x'],
    [ALONE, '6k1/8/1p6/2r5/4N3/6b1/8/7K', 'xb'],
    ['Captura los cuatro peones en cuatro saltos.', '7k/8/2p5/4p3/3p4/5p2/4N3/K7', 'x ~ x ~ x ~ x'],
  ]),
  chapter('alfil', [
    lesson('Cómo se mueve', 'k7/7p/8/8/3B4/8/8/K7', [
      ['El alfil va en diagonal, cuantas casillas quiera.', 'd4g7 ~', 'd4'],
      ['Nunca cambia de color. Este solo pisa casillas oscuras; su compañero, las claras.', 'g7f8 ~ f8a3'],
    ], [
      ['Lleva el alfil a b6.', '7k/7p/8/8/8/4B3/8/7K', 'e3b6'],
      ['Lleva el alfil a h3.', 'k7/7p/8/8/8/8/8/K4B2', 'f1h3'],
      ['Lleva el alfil a e7 en dos jugadas.', 'k7/7p/8/8/8/8/8/2B4K', '* ~ >e7'],
      ['Lleva el alfil a b7 en dos jugadas.', '7k/7p/8/8/8/8/8/K4B2', '* ~ >b7'],
      ['Lleva el alfil a h2 en dos jugadas.', 'k7/7p/8/8/8/8/3B4/K7', '* ~ >h2'],
    ]),
    lesson('Capturar', '7k/8/8/6n1/5p2/8/3B4/K7', [
      ['Captura en diagonal y tampoco salta: el peón tapa al caballo.', '', 'd2 f4'],
      ['Primero cae el peón. Después, el caballo.', 'd2f4 ~ f4g5'],
    ], [
      ['Captura la torre.', 'k7/8/8/8/6r1/8/4B3/K7', 'xr'],
      ['Captura los dos peones, uno en cada jugada.', 'k7/4p3/8/6p1/8/8/8/2B4K', 'x ~ x'],
      ['Solo un caballo está sin defensa. Captúralo.', '6k1/5p2/2n3n1/8/4B3/8/8/7K', 'e4c6'],
      ['Captura los tres peones en tres jugadas.', 'k7/4p3/8/6p1/1p6/8/8/2B4K', 'x ~ x ~ x'],
      ['A un peón no lo alcanzará nunca. Captura los otros tres.', 'k7/8/8/3pp3/8/1p3p2/8/K2B4', 'x ~ x ~ x'],
    ]),
  ], [
    ['Lleva el alfil a f8 en dos jugadas.', 'k7/7p/8/8/8/8/8/2B4K', '* ~ >f8'],
    ['Captura los tres peones en tres jugadas.', 'k7/8/8/1p6/8/3p4/2p5/K2B4', 'x ~ x ~ x'],
    [ALONE, '6k1/8/2p5/3n4/8/1B6/7K/3r4', 'xr'],
    [ORDER, 'k7/8/5p2/8/3B4/p7/1p6/7K', 'x ~ x ~ x'],
  ]),
  chapter('dama', [
    lesson('Cómo se mueve', 'k7/8/8/8/3Q4/8/8/7K', [
      ['La dama es torre y alfil a la vez: va en línea recta…', 'd4d7 ~', 'd4'],
      ['… y también en diagonal. Es la figura más fuerte.', 'd7h3'],
    ], [
      ['Lleva la dama a h4.', 'k7/8/8/8/3Q4/8/8/7K', 'd4h4'],
      ['Lleva la dama a h7.', 'k7/8/8/8/8/8/8/KQ6', 'b1h7'],
      ['Lleva la dama a g5.', 'k7/8/8/8/8/8/8/K1Q5', 'c1g5'],
      ['Lleva la dama a e8 en dos jugadas.', '8/8/8/8/8/k7/8/K5Q1', '* ~ >e8'],
      ['Lleva la dama a a7 en dos jugadas.', '8/8/8/8/7Q/8/k7/7K', '* ~ >a7'],
    ]),
    lesson('Capturar', '7k/8/8/3n4/8/8/3p4/3Q3K', [
      ['Ataca en ocho direcciones a la vez, pero no salta: el peón tapa al caballo.', '', 'd1 d2'],
      ['Primero el peón y después el caballo.', 'd1d2 ~ d2d5'],
    ], [
      ['Captura la torre.', 'k7/8/5r2/8/8/8/1Q6/7K', 'xr'],
      ['Captura los dos peones, uno en cada jugada.', '6k1/3p4/8/8/p7/8/8/Q5K1', 'x ~ x'],
      [ALONE, '2k5/3r4/8/7p/n2Q2b1/8/8/6K1', 'xn'],
      ['Captura los tres peones en tres jugadas.', '6k1/3p4/8/8/p7/7p/8/Q5K1', 'x ~ x ~ x'],
      [ALONE, '6k1/5p1r/4p3/8/2b1Q3/3p4/8/6K1', 'e4c4'],
    ]),
  ], [
    ['Lleva la dama a h8 en dos jugadas.', 'k7/8/8/8/8/8/4Q3/K7', '* ~ >h8'],
    ['Captura los cuatro peones en cuatro jugadas.', '6k1/3p4/8/8/p7/2p4p/8/Q5K1', 'x ~ x ~ x ~ x'],
    [ALONE, '6k1/p5p1/1b5r/8/8/n3Q3/8/5K2', 'xn'],
    [ORDER, '6k1/8/p7/8/p2Q1p2/8/8/7K', 'x ~ x ~ x'],
  ]),
  chapter('rey', [
    lesson('Cómo se mueve', 'k7/7p/8/8/3K4/8/8/8', [
      ['El rey va a cualquier lado, pero solo una casilla cada vez.', 'd4e5 ~', 'd4'],
      ['Es lento y es el más importante: si te lo atrapan, pierdes.', 'e5f4'],
    ], [
      ['Lleva el rey a e5.', 'k7/7p/8/8/3K4/8/8/8', 'd4e5'],
      ['Lleva el rey a f6 en dos jugadas.', 'k7/7p/8/8/3K4/8/8/8', '* ~ >f6'],
      ['Captura el peón.', 'k7/8/8/8/4K3/3p4/8/8', 'x'],
      ['Captura los dos peones, uno en cada jugada.', 'k7/8/8/2K5/2p5/3p4/8/8', 'x ~ x'],
      ['Lleva el rey a c1 en tres jugadas.', 'k7/7p/8/8/5K2/8/8/8', '* ~ * ~ >c1'],
    ]),
    lesson('Casillas prohibidas', '8/7p/3k4/8/3K4/8/8/8', [
      ['Nunca puede ponerse donde lo capturarían. Por eso dos reyes no se tocan: ninguno entra en estas casillas.', '', 'c5 d5 e5'],
      ['Tampoco puede capturar una figura defendida.', 'd4e4'],
    ], [
      ['Solo un caballo está sin defensa. Captúralo.', '7k/8/2p5/3n1n2/4K3/8/8/8', 'xn'],
      ['Las torres vigilan casi todo. Ve a la única casilla libre.', '3r3k/8/8/8/8/8/7r/4K3', 'e1f1'],
      ['La dama se ha acercado demasiado y nadie la defiende.', '7k/8/8/8/8/8/4q3/4K3', 'xq'],
      ['Solo una torre está sin defensa. Captúrala.', '7k/8/1p6/2r5/3K4/4r3/8/8', 'xr'],
      ['Ve a la única casilla libre.', '7k/8/8/8/8/8/3q4/K7', 'a1b1'],
    ]),
  ], [
    ['Lleva el rey a d4 en dos jugadas.', 'k7/7p/8/8/8/8/1K6/8', '* ~ >d4'],
    ['Solo un caballo está sin defensa. Captúralo.', '7k/5p2/4n3/5K2/4n3/8/8/8', 'xn'],
    ['Ve a la única casilla libre.', '6rk/8/8/8/8/8/r7/5K2', 'f1e1'],
    ['Captura los tres peones en tres jugadas.', 'k7/8/8/2K5/2p5/3p4/4p3/8', 'x ~ x ~ x'],
  ]),
  chapter('peon', [
    lesson('Avanzar', '7k/8/8/8/8/8/4P3/7K', [
      ['El peón avanza una casilla, siempre de frente. En su primera jugada puede avanzar dos.', 'e2e4 ~', 'e2'],
      ['Nunca retrocede: piénsalo antes de moverlo.', 'e4e5'],
    ], [
      ['Avanza el peón dos casillas.', '7k/8/8/8/8/8/3P4/7K', 'd2d4'],
      ['Lleva el peón a c4 sin avanzar dos de golpe.', '7k/8/8/8/8/8/2P5/7K', 'c2c3 ~ c3c4'],
      ['El peón de e4 está bloqueado. Mueve el otro.', '7k/8/8/4p3/4P3/8/1P6/7K', 'b2b3|b2b4'],
      ['Con negras, los peones bajan. Avanza dos casillas.', '7k/3p4/8/8/8/8/8/7K b', 'd7d5'],
      ['Lleva el peón a f5 en dos jugadas.', '7k/8/8/8/8/8/5P2/7K', 'f2f4 ~ f4f5'],
    ]),
    lesson('Capturar', '7k/8/8/3npn2/4P3/8/8/7K', [
      ['Captura en diagonal, una casilla hacia delante. De frente no captura: ese peón le cierra el paso.', '', 'd5 f5'],
      ['Es la única figura que captura de otra manera que se mueve.', 'e4d5'],
    ], [
      ['Captura la torre.', '7k/8/8/3rp3/4P3/8/8/7K', 'xr'],
      ['Puedes capturar dos figuras. Elige la que más vale.', '7k/8/8/3npq2/4P3/8/8/7K', 'xq'],
      ['Captura los dos peones, uno en cada jugada.', '7k/8/8/4p3/3p4/2P5/8/7K', 'x ~ x'],
      ['Con negras, captura el alfil.', '7k/8/8/4p3/3BP3/8/8/7K b', 'xb'],
      ['Captura los tres peones en tres jugadas.', '7k/8/8/4p3/3p4/2p5/1P6/7K', 'x ~ x ~ x'],
    ]),
    lesson('Coronar', '8/4P3/8/8/8/8/8/k6K', [
      ['Al llegar a la última fila, el peón se convierte en otra figura. Casi siempre, en dama.', 'e7e8q', 'e7'],
    ], [
      ['Corona una dama.', '8/1P6/8/8/8/8/8/k6K', 'b7b8q'],
      ['Corona en dos jugadas.', '8/8/2P5/8/8/8/k7/7K', 'c6c7 ~ c7c8q'],
      ['Corona una dama y captura la torre a la vez.', '5r2/6P1/8/8/8/k7/8/7K', 'g7f8q'],
      ['Con negras, corona una dama.', 'k7/8/8/8/8/K7/6p1/8 b', 'g2g1q'],
      ['Aquí es mejor un caballo: da jaque y ataca a la dama. Corónalo y captúrala.', '8/4P1k1/3q4/8/8/8/8/7K', 'e7e8n ~ xq'],
    ]),
    lesson('Captura al paso', '4k3/3p4/8/4P3/8/8/8/4K3 b', [
      ['El peón negro avanza dos casillas y queda al lado del tuyo.', 'd7d5'],
      ['Puedes capturarlo como si solo hubiera avanzado una. Pero solo ahora: en la jugada siguiente ya no.', 'e5d6', 'e5 d6'],
    ], [
      ['El peón de d acaba de avanzar dos casillas. Captúralo al paso.', '7k/8/8/3pP3/8/8/8/7K w - d6', 'e5d6'],
      ['El peón de b acaba de avanzar dos casillas. Captúralo al paso.', '7k/8/8/Pp6/8/8/8/7K w - b6', 'a5b6'],
      ['Con negras: el peón de e acaba de avanzar dos casillas.', '7k/8/8/8/3pP3/8/8/7K b - e3', 'd4e3'],
      ['El peón de c acaba de avanzar dos casillas; el de e ya estaba ahí. Captura al paso.', '7k/8/8/2pPp3/8/8/8/7K w - c6', 'd5c6'],
      ['Ese peón acaba de avanzar dos casillas y te da jaque. Captúralo al paso.', '7k/8/8/3pP3/4K3/8/8/8 w - d6', 'e5d6'],
    ]),
  ], [
    ['Captura la figura que más vale.', '7k/8/8/2r1b3/3P4/8/8/7K', 'xr'],
    ['Corona una dama en dos jugadas.', '8/8/6P1/8/8/8/k7/7K', 'g6g7 ~ g7g8q'],
    ['El peón de f acaba de avanzar dos casillas. Captúralo al paso.', '7k/8/8/3pPp2/8/8/8/7K w - f6', 'e5f6'],
    ['El peón de d acaba de avanzar dos casillas. Captúralo al paso y corona una dama.', '7k/8/8/3pP3/8/8/8/7K w - d6', 'e5d6 ~ d6d7 ~ d7d8q'],
  ]),
  chapter('mate', [
    lesson('Dar jaque', '6k1/5pp1/7p/8/8/8/5PPP/R5K1', [
      ['Dar jaque es atacar al rey. El rival está obligado a salir de él antes de hacer nada más.', 'a1a8 ~', 'a1'],
    ], [
      ['Da jaque con la torre.', '6k1/5pp1/7p/8/8/8/5PPP/3R2K1', '+'],
      ['Da jaque con el alfil.', '6k1/6pp/8/8/8/8/4BPPP/6K1', '+'],
      ['Da jaque con el caballo.', '6k1/5ppp/8/8/6N1/8/5PPP/6K1', '+'],
      ['Da jaque sin que puedan capturarte la dama.', '6k1/5pp1/7p/8/8/8/3Q1PPP/6K1', '+'],
      ['Da jaque sin que puedan capturarte la torre.', '2b3k1/5pp1/7p/8/8/8/1R3PPP/6K1', 'b2b8'],
    ]),
    lesson('Salir del jaque', '4r2k/8/8/8/Q7/8/3B4/4K3', [
      ['Estás en jaque. Hay tres salidas: apartar el rey, tapar el camino o capturar a quien ataca.', '', 'e1 e3 e8'],
      ['Capturar suele ser la mejor, si se puede hacer gratis.', 'a4e8'],
    ], [
      ['Captura a quien da jaque.', '6k1/8/8/4B3/8/8/5PPP/r5K1', 'xr'],
      ['Tapa el jaque con el alfil.', '4r1k1/5ppp/8/8/8/8/3P1PPP/R2QKB1R', 'f1e2'],
      ['Un jaque de caballo no se puede tapar. Aparta el rey.', '6k1/8/8/8/8/8/5nPP/7K', 'h1g1'],
      ['Sal del jaque. Solo hay una forma.', '6k1/5ppp/8/8/8/2N5/5PPP/3r2K1', 'c3d1'],
      ['Tapa el jaque con un peón: además, ataca al alfil.', '4k3/8/8/8/7b/8/PPP3PP/R2QKB2', 'g2g3'],
    ]),
    lesson('Jaque mate', '6k1/5ppp/8/8/8/8/5PPP/R5K1', [
      ['Si no sirve ninguna de las tres salidas, es jaque mate y se acaba la partida.', 'a1a8', 'a1'],
      ['El rey no puede huir: se lo impiden sus propios peones.', '', 'f7 g7 h7'],
    ], [
      ['Da mate con las dos torres: una cierra la fila y la otra remata.', '7k/R7/8/8/8/8/1R6/6K1', '#'],
      ['Da mate con la dama. Tu rey la defiende.', '7k/8/5K2/8/8/8/6Q1/8', '#'],
      ['Da mate en la última fila.', '3r2k1/5ppp/8/8/8/8/3Q1PPP/6K1', '#'],
      ['Da mate con el caballo.', '6rk/6pp/8/6N1/8/8/8/6K1', '#'],
      ['Da mate con la dama. El alfil la defiende.', '5rk1/5ppp/8/8/8/2B5/8/6QK', '#'],
    ]),
    lesson('No lo ahogues', '7k/8/8/5QK1/8/8/8/8', [
      ['Cuidado cuando al rival solo le queda el rey. Mira esta jugada.', 'f5f7', 'f5'],
      ['No hay jaque, pero el rey no tiene adónde ir. Está ahogado y son tablas: se escapa la victoria.', '', 'g8 g7 h7'],
    ], [
      ['Da mate sin ahogarlo.', '7k/8/5K2/8/8/8/8/6Q1', '#'],
      ['Da mate sin ahogarlo.', 'k7/8/1K6/8/8/8/8/2Q5', '#'],
      ['Da mate con la torre.', '7k/5K2/8/8/8/8/8/6R1', '#'],
      ['Da mate sin ahogarlo.', '8/8/8/8/8/1K6/7Q/k7', '#'],
      ['Da mate sin ahogarlo.', '1k6/8/1K6/8/8/8/8/Q7', '#'],
    ]),
  ], [
    ['Sal del jaque sin perder nada.', '6k1/5ppp/8/8/1b6/2P5/5PPP/R3K2R', 'xb'],
    ['Da mate.', '1r4k1/5ppp/8/8/8/6P1/1Q3P1P/6K1', '#'],
    ['Da mate.', 'r5rk/6pp/8/4N3/8/8/8/6K1', '#'],
    ['Da mate sin ahogar al rey.', '8/8/8/8/8/6K1/3Q4/7k', '#'],
  ]),
  chapter('enroque', [
    lesson('Cómo se enroca', 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq', [
      ['El rey se mueve dos casillas y la torre salta a su lado. Este es el enroque corto.', 'e1g1', 'e1 g1'],
      ['Hacia el otro lado es el largo. En los dos, el rey queda a salvo y la torre entra en juego.', 'e8c8', 'e8 c8'],
    ], [
      ['Haz el enroque corto: lleva el rey a g1.', '4k3/8/8/8/8/8/5PPP/4K2R w K', 'e1g1'],
      ['Haz el enroque largo: lleva el rey a c1.', '4k3/8/8/8/8/8/PPP5/R3K3 w Q', 'e1c1'],
      ['El alfil estorba. Sácalo y enroca.', '7k/8/8/8/8/5NP1/4PP1P/4KB1R w K', 'f1g2|f1h3 ~ e1g1'],
      ['Con negras, haz el enroque corto.', '4k2r/5ppp/8/8/8/8/8/4K3 b k', 'e8g8'],
      ['Con negras, haz el enroque largo.', 'r3k3/ppp5/8/8/8/8/8/4K3 b q', 'e8c8'],
    ]),
    lesson('Cuándo no se puede', '5r1k/8/8/8/8/8/PPPPP1PP/R3K2R w KQ', [
      ['El rey no puede pasar por una casilla atacada, así que aquí no hay enroque corto.', '', 'f1'],
      ['Tampoco se enroca estando en jaque, ni si ese rey o esa torre ya se han movido. Por el otro lado nada lo impide.', 'e1c1'],
    ], [
      ['Enroca por el único lado posible.', '7k/8/b7/8/8/8/P2P1PPP/R3K2R w KQ', 'e1c1'],
      ['Atacan b1 y g1. La torre sí puede pasar por una casilla atacada; el rey, no.', '1r4rk/8/8/8/8/8/P1PPPP1P/R3K2R w KQ', 'e1c1'],
      ['En jaque no se enroca. Tápalo primero y enroca después.', '4r2k/8/8/8/8/8/PPPP1PPP/R3KB1R w KQ', 'f1e2 ~ e1g1'],
      ['La torre de h1 ya se había movido. Enroca.', '7k/8/8/8/8/8/PPPP1PPP/R3K2R w Q', 'e1c1'],
      ['Con negras, enroca por el único lado posible.', 'r3k2r/p1p2ppp/8/8/8/8/8/3R3K b kq', 'e8g8'],
    ]),
  ], [
    ['Haz el enroque largo.', '4k3/8/8/8/8/8/PPP2PPP/R3K2R w KQ', 'e1c1'],
    ['Enroca por el único lado posible.', '3r3k/8/8/8/8/8/PPP2PPP/R3K2R w KQ', 'e1g1'],
    ['Saca lo que estorba y enroca.', '7k/8/8/8/8/3P4/PPP2PPP/R1B1K3 w Q', '* ~ e1c1'],
    ['Estás en jaque. Tápalo y enroca corto.', '4k3/8/8/8/1b6/8/PP3PPP/R1B1K2R w KQ', 'c1d2 ~ e1g1'],
  ]),
];
