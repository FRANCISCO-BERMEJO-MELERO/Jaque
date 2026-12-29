import type { Color } from '../rules/index.ts';

export interface SheetLine {
  readonly name: string;
  /** Jugadas en notación inglesa. */
  readonly moves: string;
}
export interface Pitfall extends SheetLine {
  /** Quién se equivoca. */
  readonly side: Color;
  readonly why: string;
}

/** Una ficha para estudiar una apertura. */
export interface Sheet {
  readonly id: string;
  readonly title: string;
  /** Con qué color se estudia. */
  readonly color: Color;
  readonly idea: string;
  readonly white: string;
  readonly black: string;
  readonly lines: readonly SheetLine[];
  readonly pitfalls: readonly Pitfall[];
}

export const SHEETS: readonly Sheet[] = [
  {
    id: 'italiana', title: 'Apertura italiana', color: 'w',
    idea: 'El alfil sale a c4 y apunta a f7, el punto que solo defiende el rey. Se desarrolla rápido, se enroca pronto y después se discute el centro.',
    white: 'Enrocar, jugar c3 y d3 y llevar el caballo de b1 a g3 pasando por d2 y f1. El avance d4 llega cuando está preparado.',
    black: 'Desarrollar los caballos y el alfil de rey, enrocar y buscar el momento de jugar …d5.',
    lines: [
      { name: 'Tranquila, con c3 y d3', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6' },
      { name: 'Centro abierto, con d4', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5' },
      { name: 'Dos caballos, tranquila', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6' },
      { name: 'Dos caballos, ataque a f7', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4 Ne5' },
      { name: 'Dos caballos, con d4', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O Nxe4 Re1 d5 Bxd5 Qxd5 Nc3 Qa5 Nxe4 Be6' },
      { name: 'Defensa húngara', moves: 'e4 e5 Nf3 Nc6 Bc4 Be7 d4 exd4 Nxd4 Nf6 Nc3 O-O O-O' },
    ],
    pitfalls: [
      { name: 'Seguir comiendo tras 3… Cd4', moves: 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#', side: 'w', why: 'La dama entra por g2 y el caballo da mate en f3, porque el alfil de e2 está clavado. Es más sencillo no comer en e5 y jugar 4. Cxd4.' },
      { name: 'Echar al caballo de g5 con …h6', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 h6 Nxf7', side: 'b', why: 'El caballo entra en f7 y ataca a la vez la dama y la torre. La amenaza se corta con 4… d5.' },
    ],
  },
  {
    id: 'e5', title: 'Defensa con 1… e5', color: 'b',
    idea: 'Se ocupa el centro con la misma jugada que el rival y se responde a sus amenazas desarrollando figuras. Sirve contra todo lo que siga a 1. e4.',
    white: 'Presionar el peón de e5, sobre todo atacando el caballo de c6 que lo defiende, y preparar d4.',
    black: 'Desarrollar con …Cc6 y …Cf6, enrocar y no ceder el centro sin recibir nada a cambio.',
    lines: [
      { name: 'Contra la española', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O' },
      { name: 'Contra la española del cambio', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5' },
      { name: 'Contra la italiana', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O O-O' },
      { name: 'Contra el ataque a f7', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6' },
      { name: 'Contra la escocesa', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5' },
      { name: 'Contra los cuatro caballos', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Nd4' },
      { name: 'Contra la vienesa', moves: 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4' },
      { name: 'Contra el gambito de rey', moves: 'e4 e5 f4 exf4 Nf3 d5 exd5 Nf6' },
    ],
    pitfalls: [
      { name: 'Defender e5 con 2… f6', moves: 'e4 e5 Nf3 f6 Nxe5 fxe5 Qh5+', side: 'b', why: 'Con el peón en f6 el rey queda al descubierto: si se captura el caballo, el jaque de dama en h5 gana material y deja al rey sin refugio.' },
      { name: 'Responder 2. Dh5 con 2… g6', moves: 'e4 e5 Qh5 g6 Qxe5+', side: 'b', why: 'La dama captura en e5 con jaque y ataca también la torre de h8. Primero se defiende el peón con 2… Cc6.' },
      { name: 'El alfil encerrado de la española', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4 c5 Qd5 Be6 Qc6+ Bd7 Qd5 c4', side: 'w', why: 'Al recuperar en d4 con la dama, los peones negros ganan tiempo atacándola y encierran el alfil de b3.' },
    ],
  },
  {
    id: 'gdr', title: 'Gambito de dama rehusado', color: 'b',
    idea: 'Contra 1. d4 y 2. c4 se sostiene el peón de d5 con …e6. La posición es sólida, y el trabajo pendiente es dar salida al alfil de c8.',
    white: 'Presionar d5 con el caballo de c3 y el alfil de g5, y elegir entre cambiar en d5 o jugar por el centro con e4.',
    black: 'Enrocar pronto y liberarse con …c5, con …b6 y …Ab7, o cambiando figuras con …Ce4.',
    lines: [
      { name: 'Ortodoxa, con …b6', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6' },
      { name: 'Defensa Lasker, con …Ce4', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 Ne4 Bxe7 Qxe7' },
      { name: 'Variante del cambio', moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 c6 Bd3 O-O' },
      { name: 'Con el alfil en f4', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4 O-O e3 c5' },
      { name: 'Contra la catalana', moves: 'd4 d5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O dxc4' },
      { name: 'Contra el sistema Londres', moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6' },
    ],
    pitfalls: [
      { name: 'Comer el peón de d5 creyendo que hay clavada', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+', side: 'w', why: 'El caballo se mueve aunque se pierda la dama: el jaque en b4 la recupera, y las negras salen con una pieza de más.' },
      { name: 'Aferrarse al peón de c4', moves: 'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3', side: 'b', why: 'La dama ataca la torre de a8, y no hay forma de salvarla sin entregar otra pieza. El peón de c4 no se defiende con …b5.' },
    ],
  },
  {
    id: 'siciliana', title: 'Contra la siciliana', color: 'w',
    idea: 'Con 2. c3 se prepara d4 para tener dos peones en el centro, y se evita la teoría de la siciliana abierta.',
    white: 'Jugar d4, recuperar con el peón de c3 y desarrollar deprisa.',
    black: 'Atacar el centro cuanto antes, con …d5 o con …Cf6.',
    lines: [
      { name: 'Con 2… d5', moves: 'e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3 e6 Bd3 Nc6 O-O' },
      { name: 'Con 2… Cf6', moves: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6 Bc4' },
      { name: 'Con 2… e6', moves: 'e4 c5 c3 e6 d4 d5 exd5 exd5 Nf3 Nc6 Bb5' },
    ],
    pitfalls: [
      { name: 'Llevar el caballo a e4', moves: 'e4 c5 c3 Nf6 e5 Ne4 d3', side: 'b', why: 'El caballo no tiene ninguna casilla segura. Desde f6 tiene que ir a d5.' },
    ],
  },
  {
    id: 'francesa', title: 'Contra la francesa', color: 'w',
    idea: 'Con 3. e5 se gana espacio y el alfil de c8 queda encerrado detrás de sus peones.',
    white: 'Sostener el peón de d4 con c3 y Cf3, y usar el espacio en el flanco de rey.',
    black: 'Atacar la base de la cadena de peones, que es d4, con …c5, …Cc6 y …Db6.',
    lines: [
      { name: 'Con …Db6', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Nh6 b4' },
      { name: 'Con …Ad7', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Bd7 Be2 Nge7 O-O' },
      { name: 'Con …Cge7', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Nge7 Na3 cxd4 cxd4' },
    ],
    pitfalls: [
      { name: 'Comer en d4 antes de tiempo', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4 Bb5+', side: 'b', why: 'El jaque del alfil descubre el ataque de la dama blanca, y la negra se pierde. Antes hay que jugar …Ad7.' },
    ],
  },
  {
    id: 'caro-kann', title: 'Contra la Caro-Kann', color: 'w',
    idea: 'También aquí se avanza con 3. e5 para ganar espacio, aunque el alfil negro sale a f5 antes de cerrar con …e6.',
    white: 'Desarrollar con Cf3 y Ae2, enrocar y mantener el centro.',
    black: 'Sacar el alfil a f5 y golpear el centro con …c5.',
    lines: [
      { name: 'Con …Af5', moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3' },
      { name: 'Con …Af5 y desarrollo tranquilo', moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 Nd7 O-O Ne7' },
      { name: 'Con 3… c5', moves: 'e4 c6 d4 d5 e5 c5 dxc5 e6 Be3' },
    ],
    pitfalls: [
      { name: 'El mate ahogado en d6', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6 Nd6#', side: 'b', why: 'La dama de e2 clava el peón de e7, así que nadie puede capturar el caballo, y el rey no tiene salida.' },
    ],
  },
  {
    id: 'espanola', title: 'Apertura española', color: 'w',
    idea: 'El alfil sale a b5 y presiona el caballo que defiende e5. La lucha es larga: se trata de construir el centro con calma.',
    white: 'Enrocar, jugar Te1 y c3 y preparar d4 para tener dos peones en el centro.',
    black: 'Echar al alfil con …a6 y …b5, enrocar y sostener el peón de e5.',
    lines: [
      { name: 'Cerrada', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3' },
      { name: 'Variante del cambio', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4' },
      { name: 'Berlinesa', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8' },
      { name: 'Con …d6', moves: 'e4 e5 Nf3 Nc6 Bb5 d6 d4 Bd7 Nc3 Nf6 O-O' },
      { name: 'Con …Ac5', moves: 'e4 e5 Nf3 Nc6 Bb5 Bc5 c3 Nf6 d4 exd4 e5' },
    ],
    pitfalls: [
      { name: 'Retirar el alfil tras 6… c6', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Ne7 Nxe5 c6 Ba4 Qa5+', side: 'w', why: 'La dama da jaque y captura después el caballo de e5. En su lugar, 7. Cc4 salva las dos figuras, porque si capturan el alfil hay mate en d6.' },
    ],
  },
  {
    id: 'escocesa', title: 'Apertura escocesa', color: 'w',
    idea: 'Con 3. d4 se abre el centro enseguida. Hay menos teoría que en la española y las figuras salen deprisa.',
    white: 'Mantener un caballo fuerte en d4 o cambiarlo en c6, y desarrollar con rapidez.',
    black: 'Atacar el caballo de d4 con …Ac5 o el peón de e4 con …Cf6.',
    lines: [
      { name: 'Con …Ac5', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4' },
      { name: 'Con …Cf6 y e5', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4' },
      { name: 'Cuatro caballos', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4 Nxc6 bxc6 Bd3 d5 exd5 cxd5 O-O O-O' },
      { name: 'Con …Dh4', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4 Nc3 Bb4 Be2 Qxe4 Nb5' },
    ],
    pitfalls: [
      { name: 'Olvidarse de f2', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 Qf6 Nb4 Qxf2#', side: 'w', why: 'La dama y el alfil apuntan a f2. Antes de salvar el caballo hay que defender ese punto, con 6. Dd2 o 6. Df3.' },
    ],
  },
  {
    id: 'escandinava', title: 'Contra la escandinava', color: 'w',
    idea: 'Las negras atacan e4 en la primera jugada. Se captura, y cuando la dama recupera se la ataca desarrollando.',
    white: 'Sacar el caballo a c3 ganando un tiempo, ocupar el centro con d4 y desarrollar.',
    black: 'Poner la dama a salvo, sacar el alfil de c8 y cerrar con …c6 y …e6.',
    lines: [
      { name: 'Con …Da5', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5' },
      { name: 'Con …Dd6', moves: 'e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6 Nf3 c6 g3 Bf5' },
      { name: 'Con …Dd8', moves: 'e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3' },
      { name: 'Con …Cf6', moves: 'e4 d5 exd5 Nf6 d4 Nxd5 Nf3 g6 c4 Nb6' },
    ],
    pitfalls: [
      { name: 'Llevar la dama a c6', moves: 'e4 d5 exd5 Qxd5 Nc3 Qc6 Bb5', side: 'b', why: 'El alfil clava la dama contra el rey, y se pierde. A c6 no se puede ir: las casillas buenas son a5, d6 y d8.' },
    ],
  },
  {
    id: 'londres', title: 'Sistema Londres', color: 'w',
    idea: 'Las blancas montan siempre la misma estructura: alfil en f4, peones en e3 y c3 y caballos en d2 y f3. Se aprende rápido y es sólida.',
    white: 'Desarrollar en ese orden, poner el alfil en d3 y llevar un caballo a e5.',
    black: 'Atacar el centro con …c5 y el peón de b2 con …Db6.',
    lines: [
      { name: 'Con …c5 y …e6', moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3' },
      { name: 'Con …Db6', moves: 'd4 d5 Bf4 c5 e3 Nc6 c3 Qb6 Qb3 c4 Qc2' },
      { name: 'Con …Ad6', moves: 'd4 d5 Bf4 Nf6 e3 e6 Nd2 Bd6 Bg3 O-O Bd3' },
      { name: 'Con …Af5', moves: 'd4 d5 Bf4 Nf6 e3 Bf5 c4 e6 Qb3' },
    ],
    pitfalls: [
      { name: 'Comer en b2 con la dama', moves: 'd4 d5 Bf4 c5 e3 Qb6 Nc3 Qxb2 Nxd5', side: 'b', why: 'El caballo entra en d5 y amenaza saltar a c7 con jaque. El peón de b2 sale carísimo.' },
    ],
  },
  {
    id: 'eslava', title: 'Contra la eslava', color: 'w',
    idea: 'Las negras sostienen d5 con el peón de c, sin encerrar su alfil. Se desarrolla con calma y se busca avanzar e4.',
    white: 'Sacar los caballos, recuperar el peón si capturan en c4 y preparar e4.',
    black: 'Sacar el alfil a f5 antes de jugar …e6, o capturar en c4.',
    lines: [
      { name: 'Principal, con …dxc4', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O' },
      { name: 'Variante del cambio', moves: 'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 Nc6 e3' },
      { name: 'Tranquila, con e3', moves: 'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Nh4 Bg6' },
      { name: 'Semieslava', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5' },
    ],
    pitfalls: [
      { name: 'Sacar el alfil antes de tiempo', moves: 'd4 d5 c4 c6 Nf3 Bf5 cxd5 cxd5 Qb3 Qd7 Nc3 Nf6 Ne5', side: 'b', why: 'Con el alfil fuera, b7 y d5 quedan débiles, y la dama y el caballo blancos los atacan. Primero se juega 3… Cf6.' },
    ],
  },
  {
    id: 'gda', title: 'Gambito de dama aceptado', color: 'w',
    idea: 'Las negras capturan en c4, pero no pueden conservar el peón. A cambio, las blancas ocupan el centro.',
    white: 'Recuperar en c4 con el alfil, enrocar y avanzar e4 cuando se pueda.',
    black: 'Devolver el peón y atacar el centro con …c5 o …e5.',
    lines: [
      { name: 'Clásica', moves: 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6' },
      { name: 'Con e4', moves: 'd4 d5 c4 dxc4 e4 e5 Nf3 exd4 Bxc4 Nc6 O-O' },
      { name: 'Con e3', moves: 'd4 d5 c4 dxc4 e3 e5 Bxc4 exd4 exd4 Nf6' },
    ],
    pitfalls: [
      { name: 'Defender el peón con …b5', moves: 'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3', side: 'b', why: 'La dama ataca la torre de a8, y no hay forma de salvarla sin entregar otra figura.' },
    ],
  },
  {
    id: 'india-rey', title: 'Contra la india de rey', color: 'w',
    idea: 'Las negras dejan el centro a las blancas para atacarlo después, y suelen ir a por el rey. Se usa el espacio en el flanco de dama.',
    white: 'Ocupar el centro, enrocar y avanzar por el flanco de dama con c5.',
    black: 'Jugar …e5 y, si se cierra el centro, atacar con …f5.',
    lines: [
      { name: 'Clásica', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7' },
      { name: 'Sämisch, con f3', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 d5 Nh5 Qd2' },
      { name: 'Cuatro peones', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6 Be2 exd5 cxd5' },
      { name: 'Averbaj, con Ag5', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 c5 d5' },
    ],
    pitfalls: [
      { name: 'Capturar en e4', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O exd4 Nxd4 Nxe4 Nxe4 Re8 Bf3', side: 'b', why: 'El caballo no se recupera: el alfil defiende e4, y las blancas se quedan con una figura de más.' },
    ],
  },
  {
    id: 'nimzoindia', title: 'Defensa nimzoindia', color: 'b',
    idea: 'El alfil sale a b4 y clava el caballo de c3, que es quien apoya el avance e4. Así se frena el centro sin ocuparlo.',
    white: 'Conseguir la pareja de alfiles y avanzar en el centro.',
    black: 'Controlar e4, cambiar en c3 si conviene y atacar los peones doblados.',
    lines: [
      { name: 'Con e3', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6' },
      { name: 'Con Dc2', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6 Bg5 Bb7' },
      { name: 'Con a3', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 a3 Bxc3+ bxc3 c5 e3 Nc6 Bd3' },
      { name: 'Con Cf3', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 Nf3 b6 Bg5 Bb7 e3 h6 Bh4' },
    ],
    pitfalls: [
      { name: 'Retirar el alfil a a5', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 a3 Ba5 b4 Bb6 c5', side: 'b', why: 'Los peones lo persiguen y se queda sin casillas. Contra a3 se cambia en c3.' },
    ],
  },
  {
    id: 'petrov', title: 'Contra la Petrov', color: 'w',
    idea: 'Las negras contraatacan en e4 en vez de defender e5. Suele llevar a posiciones igualadas y abiertas.',
    white: 'Capturar en e5, volver con el caballo y ganar tiempo atacando el de e4.',
    black: 'Echar al caballo con …d6 antes de capturar en e4.',
    lines: [
      { name: 'Clásica', moves: 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7' },
      { name: 'Con Cc3', moves: 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 Nc3 Nxc3 dxc3 Be7 Be3' },
      { name: 'Con De2', moves: 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 Qe2 Qe7 d3 Nf6' },
    ],
    pitfalls: [
      { name: 'Capturar en e4 enseguida', moves: 'e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6 Nc6+', side: 'b', why: 'El caballo da jaque a la descubierta y ataca a la dama. Antes de capturar hay que jugar 3… d6.' },
    ],
  },
  {
    id: 'gambito-rey', title: 'Contra el gambito de rey', color: 'b',
    idea: 'Las blancas entregan un peón para abrir la columna f. Se acepta, y se devuelve si hace falta para desarrollar.',
    white: 'Ocupar el centro con d4, recuperar f4 y atacar f7.',
    black: 'Capturar, jugar …d5 pronto y no aferrarse al peón.',
    lines: [
      { name: 'Con …d5', moves: 'e4 e5 f4 exf4 Nf3 d5 exd5 Nf6 Bc4 Nxd5 O-O Be6' },
      { name: 'Con …d6 y …g5', moves: 'e4 e5 f4 exf4 Nf3 d6 d4 g5 h4 g4 Ng1' },
      { name: 'Contra el gambito del alfil', moves: 'e4 e5 f4 exf4 Bc4 Nf6 Nc3 c6' },
    ],
    pitfalls: [
      { name: 'Tapar el jaque con g3', moves: 'e4 e5 f4 exf4 d4 Qh4+ g3 fxg3 hxg3 Qxh1', side: 'w', why: 'Al recuperar en g3 se abre la columna h y cae la torre. Por eso antes se juega 3. Cf3, que evita el jaque.' },
    ],
  },
];
