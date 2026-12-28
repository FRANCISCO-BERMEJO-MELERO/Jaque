import { chapter, lesson } from './build.ts';
import type { Content } from './course.ts';

/** La columna de defensa. Las jugadas de las demostraciones están comprobadas con Stockfish. */
export const DEFENCE: readonly Content[] = [
  chapter('parar',
    lesson('Apartarse', 'Lleva al rey a la casilla más segura.', '6k1/5ppp/8/8/1q6/8/5PPP/4K2R', [
      ['De un jaque se sale de tres maneras. La primera es apartarse.', '', 'e1 b4'],
      ['No vale cualquier casilla: mira qué jaques vendrán después.', 'e1e2'],
    ]),
    lesson('Tapar', 'Tapa el jaque con otra figura.', '6k1/5ppp/8/8/8/8/3N1PPP/r5K1', [
      ['La segunda es poner algo en medio.', '', 'a1 g1'],
      ['El caballo tapa y además queda defendido por el rey.', 'd2f1'],
    ]),
    lesson('Capturar', 'Captura la figura que da jaque.', '6k1/5ppp/8/8/8/1N6/5PPP/r5K1', [
      ['La tercera es capturar a quien da jaque. Mírala siempre la primera.', '', 'b3 a1'],
      ['Se acabó la amenaza.', 'b3a1'],
    ])),
  chapter('cambiar',
    lesson('Cambiar las damas', 'Cambia las damas y aprovecha lo que queda.', '2b3k1/2p2pp1/3q3p/8/8/3Q4/5PPP/R5K1', [
      ['Tienes una torre por un alfil. Sin damas, tu rey está a salvo y la ventaja se nota más.', 'd3d6 c7d6'],
      ['Ahora la torre entra sin miedo.', 'a1a8'],
    ]),
    lesson('Cambiar si vas ganando', 'Cambia figuras y quédate con lo mejor.', '4rk2/5ppp/8/8/8/P7/1P3PPP/4R1K1', [
      ['Si vas ganando, cambia figuras, no peones. Cada cambio acerca un final ganado.', 'e1e8 f8e8'],
      ['Dos peones sin rival enfrente y ninguna torre que los pare.', 'b2b4', 'a3 b4'],
    ])),
  chapter('devolver',
    lesson('Para frenar', 'Vas por delante. Devuelve algo y corta el ataque.', 'rnbqkbnr/pppp1ppp/8/8/2B1P3/8/PB3PPP/RN1QK1NR b KQkq', [
      ['Las negras tienen dos peones de más, pero las blancas atacan. Devuelven uno para sacar las figuras.', 'd7d5 c4d5 g8f6'],
      ['Si las blancas van a por la dama, la recuperan con jaque.', 'd5f7 e8f7 d1d8 f8b4 d8d2 b4d2'],
      ['Ya no hay ataque, y la partida está igualada.'],
    ]),
    lesson('Para simplificar', 'Vas por delante. Devuelve material y llega a algo más sencillo.', '8/5kp1/4n2p/8/8/PP6/5PPP/4R1K1', [
      ['Tienes torre por caballo. Puedes seguir así, o dejarlo sin nada que hacer.', 'e1e6 f7e6'],
      ['Devuelves la ventaja, pero tus dos peones no tienen quien los pare.', 'g1f1', 'a3 b3'],
    ])),
  chapter('cuidar',
    lesson('Mover un peón', 'Defiende tu enroque con un peón.', 'r5k1/5ppp/8/8/8/8/5PPP/3R2K1', [
      ['Tu rey no tiene salida: un jaque en la primera fila sería mate.', '', 'g1'],
      ['Un paso de peón le abre una ventana. Uno basta: cada peón movido también debilita.', 'h2h3', 'h2'],
    ]),
    lesson('Traer un defensor', 'Acerca una figura a tu rey para defenderlo.', '6k1/5ppp/3b4/8/7q/8/3N1PPP/3Q1RK1', [
      ['La dama y el alfil apuntan a h2.', '', 'h4 d6 h2'],
      ['El caballo vuelve a su mejor sitio: defiende h2 y de paso ataca a la dama.', 'd2f3'],
    ]),
    lesson('Quitar al rey', 'Aparta a tu rey del peligro.', '6k1/pp3ppp/1b6/8/5P2/8/PP1N2PP/3Q1RK1', [
      ['Desde que se movió el peón de f, el rey está en una diagonal abierta.', '', 'b6 g1'],
      ['En el rincón, el alfil ya no lo alcanza.', 'g1h1'],
    ])),
  chapter('contra',
    lesson('Con un jaque', 'Algo tuyo está atacado. No lo salves: contesta con un jaque.', '3r2k1/5ppp/8/8/8/3B4/3Q1PPP/6K1', [
      ['La torre presiona a tu alfil. Antes de defender, mira qué puedes atacar tú.', '', 'd8 d3'],
      ['El alfil se va con jaque, y la torre se queda sola ante la dama.', 'd3h7 g8h7 d2d8'],
    ]),
    lesson('Con algo más grave', 'Algo tuyo está atacado. Responde con una amenaza mayor.', '1r4k1/5p1p/5Pp1/8/8/1n6/3Q1PPP/R5K1', [
      ['El caballo ataca a la vez la dama y la torre. Parece que algo se pierde.', '', 'd2 a1'],
      ['Pero la dama amenaza mate, y eso va antes.', 'd2h6 b3a1 h6g7'],
    ])),
  chapter('tablas',
    lesson('Jaque continuo', 'Vas perdiendo. Sálvate a base de jaques.', '6k1/6p1/5p2/7Q/8/8/rr6/7K', [
      ['Tienen dos torres por la dama y amenazan mate. Pero su rey no puede escapar de los jaques.', 'h5e8 g8h7', 'h1'],
      ['Si la posición se repite tres veces, son tablas.', 'e8h5 h7g8 h5e8'],
    ]),
    lesson('Buscar el ahogado', 'Vas perdiendo. Entrega lo que te queda para acabar ahogado.', '7k/R7/8/8/8/6q1/8/7K', [
      ['Tu rey no tiene jugadas. Si además te quedas sin torre, no podrás mover: son tablas.', '', 'h1'],
      ['Así que hay que regalarla, y con jaque.', 'a7a8 h8g7 a8g8 g7g8'],
    ])),
  chapter('fortaleza',
    lesson('El alfil equivocado', 'Tienen un alfil y un peón de más. Solo una jugada hace tablas.', '8/1k6/8/P7/2K5/4B3/8/8 b', [
      ['El peón corona en a8, una casilla clara, y el alfil va por las oscuras. Nunca podrá echar al rey de ahí.', '', 'a8 e3'],
      ['Basta con quedarse en el rincón: si se acercan demasiado, es ahogado.', 'b7a8 c4b5 a8b8 b5b6 b8a8'],
    ]),
    lesson('Contra la dama', 'Un peón a punto de coronar contra una dama. Solo una jugada hace tablas.', '1K6/2P5/1q6/8/8/8/8/6k1', [
      ['Una dama suele ganar a un peón en la séptima. Con los de torre y los de alfil hay un truco.', '', 'c7'],
      ['El rey se aparta al rincón. Si la dama captura el peón, es ahogado.', 'b8a8 b6c7'],
    ])),
];
