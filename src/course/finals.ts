import { chapter, lesson } from './build.ts';
import type { Content } from './course.ts';

/** La columna de finales. Las posiciones exactas salen de la tabla de finales. Las jugadas de las demostraciones están comprobadas con Stockfish. */
export const FINALS: readonly Content[] = [
  chapter('final-dama',
    lesson('Sin ahogarlo', 'Da mate. Ojo: alguna jugada lo deja ahogado.', '7k/8/5K2/8/8/8/8/1Q6', [
      ['Con la dama en g6, el rey no tendría casillas ni jaque: ahogado, y tablas.', '', 'g6'],
      ['Antes de cada jugada, comprueba que le queda alguna.', 'b1g1 h8h7'],
      ['Y el mate llega solo, con el rey apoyando.', 'g1g7'],
    ]),
    lesson('Traer al rey', 'Hay mate en dos.', '4k3/8/8/8/4K3/8/1Q6/8', [
      ['La dama sola no puede. Encierra al rey en la última fila…', 'b2b7 e8f8', 'b7'],
      ['… y después se acerca el tuyo.', 'e4f5 f8e8 f5f6 e8f8 b7f7'],
    ])),
  chapter('final-torre',
    lesson('Cara a cara', 'Da mate con la torre.', '3k4/8/3K4/8/8/8/8/7R', [
      ['Con los reyes frente a frente, el tuyo le quita las tres casillas de delante.', '', 'd6 d8'],
      ['Un jaque de lado, y es mate.', 'h1h8'],
    ]),
    lesson('La jugada de espera', 'Hay mate en dos.', '1k6/7R/2K5/8/8/8/8/8', [
      ['Los reyes no están frente a frente. Hace falta que mueva él.', 'h7g7', 'b8 c6'],
      ['La torre pierde un tiempo sin soltar la fila, y el rey cae en la trampa.', 'b8c8 g7g8'],
    ])),
  chapter('cuadrado',
    lesson('¿Llega el rey?', 'Mira si su rey llega a tiempo. Solo una jugada gana.', '8/8/8/P4k2/8/8/8/6K1', [
      ['Dibuja un cuadrado desde el peón hasta la última fila. Si el rey no puede entrar, no llega.', '', 'a5 a8 d8 d5'],
      ['Está fuera, y mueves tú: el peón corre solo.', 'a5a6 f5e6 a6a7 e6d7 a7a8q'],
    ]),
    lesson('Entrar a tiempo', 'Tienes que alcanzar el peón. Solo una jugada hace tablas.', '8/8/8/P3k3/8/8/8/6K1 b', [
      ['Ahora mueven las negras, y su rey está al borde del cuadrado.', '', 'a5 a8 d8 d5'],
      ['Entra en él y alcanza el peón.', 'e5d6 a5a6 d6c7 a6a7 c7b7'],
    ])),
  chapter('oposicion',
    lesson('Tomarla', 'Pon tu rey frente al suyo. Solo una jugada gana.', '8/8/4k3/8/8/4K3/4P3/8', [
      ['Con los reyes frente a frente y una casilla en medio, pierde quien tiene que mover.', 'e3e4', 'e4 e6'],
      ['Su rey se aparta y el tuyo avanza.', 'e6d6 e4f5'],
    ]),
    lesson('Defenderse', 'Con un peón menos, ponte frente a su rey. Solo una jugada hace tablas.', '4k3/8/8/4K3/4P3/8/8/8 b', [
      ['También sirve para defender. Las negras se ponen enfrente.', 'e8e7', 'e5 e7'],
      ['Y cada vez que el rey blanco cambia de lado, lo siguen.', 'e5d5 e7d7 e4e5 d7e7'],
    ])),
  chapter('clave',
    lesson('El rey, por delante', 'Lleva tu rey por delante del peón. Solo una jugada gana.', '4k3/8/8/8/8/4K3/4P3/8', [
      ['Cada peón tiene sus casillas clave. Si tu rey pisa una, el peón corona.', '', 'd4 e4 f4'],
      ['Por eso primero va el rey, y el peón espera.', 'e3e4 e8e7 e4e5'],
    ]),
    lesson('Cerrarle el paso', 'No dejes que su rey llegue. Solo una jugada hace tablas.', '8/8/4k3/8/8/8/3KP3/8 b', [
      ['Quien defiende tiene que llegar antes a esas casillas.', 'e6d6', 'd4 e4 f4'],
      ['Y cuando el rey blanco avanza, ponerse enfrente.', 'd2d3 d6d5'],
    ])),
  chapter('finales-menores',
    lesson('El alfil', 'Es un final de alfil. Úsalo desde lejos.', '6k1/p5pp/8/8/8/3B4/PP4PP/6K1', [
      ['El alfil llega de un lado a otro en una jugada. Con peones en los dos flancos es muy fuerte.', '', 'd3'],
      ['Da jaque, y después vigila los dos lados desde el centro.', 'd3c4 g8f8 c4d5', 'd5'],
    ]),
    lesson('El caballo', 'Es un final de caballo. Mira todos los saltos.', '6k1/p5pp/8/8/2N5/8/PP4PP/6K1', [
      ['El caballo es lento, pero puede atacar casillas de los dos colores.', 'c4d6 g8f8', 'd6'],
      ['Piensa adónde quieres llegar y cuenta los saltos.', 'd6b5', 'a7'],
    ]),
    lesson('Alfil contra caballo', 'Alfil contra caballo. Encuentra la mejor jugada.', '6k1/p6p/8/n7/8/3B4/PP4PP/6K1', [
      ['Un caballo en la banda tiene pocas casillas. El alfil puede quitárselas.', 'd3e4 g8f7', 'b7 c6'],
      ['Con un peón se le cierran las que faltan. Ya no puede moverse sin perderse.', 'b2b3', 'c4 b3'],
    ])),
  chapter('finales-torres',
    lesson('Detrás del peón', 'Lleva la torre detrás del peón pasado.', '6k1/r4pp1/7p/P7/8/8/5PPP/3R2K1', [
      ['Las torres van detrás de los peones pasados, sean tuyos o del rival.', 'd1a1', 'a1 a5'],
      ['Cada paso del peón le da más sitio a tu torre y le quita sitio a la otra.'],
    ]),
    lesson('El rey, al frente', 'Mueve el rey: en estos finales también ataca.', '6k1/5ppp/r7/P7/R7/8/5PPP/6K1', [
      ['Las dos torres están atadas al peón. Decide quién acerca antes a su rey.', 'g1f1 g8f8 f1e2 f8e7'],
      ['El tuyo va a ayudarlo.', 'e2d3 e7d7 d3c4', 'c4 a5'],
    ]),
    lesson('El puente', 'Tu rey tapa a tu peón. Gana con una jugada de torre.', '3K4/3P2k1/8/8/8/8/2r5/5R2', [
      ['Tu rey está delante del peón y, si sale, le dan jaques. La torre va a la cuarta fila.', 'f1f4 c2c1', 'f4'],
      ['Ahora sí, sale el rey.', 'd8e7 c1e1 e7d6 e1d1 d6e6 d1e1 e6d5 e1d1'],
      ['Y la torre tapa el último jaque. Es la posición de Lucena.', 'f4d4'],
    ]),
    lesson('La barrera', 'Con un peón menos, solo una jugada de torre hace tablas.', '4k3/7R/8/3KP3/8/8/r7/8 b', [
      ['La torre negra se pone en la sexta fila y no deja pasar al rey.', 'a2a6', 'a6'],
      ['Si el peón avanza, el rey blanco pierde su refugio, y la torre da jaques por detrás.', 'e5e6 a6a1 d5d6 a1d1'],
      ['Así se defiende. Es la posición de Philidor.'],
    ])),
];
