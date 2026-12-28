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
];
