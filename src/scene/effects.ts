/** Las opciones de animación, con el nombre que se enseña. */
type Texts<K extends string> = Readonly<Record<K, readonly [name: string, note: string]>>;

export type MoveStyle = 'caracter' | 'salto' | 'peso' | 'estela';
export type CaptureStyle = 'anicos' | 'polvo' | 'portal' | 'derribo';
export type MateStyle = 'onda' | 'rayo' | 'derrumbe';
export type CameraStyle = 'cine' | 'giro' | 'fija';

export const MOVES: Texts<MoveStyle> = {
  caracter: ['Con carácter', 'El caballo salta, la torre embiste, el alfil se inclina, la dama deja estela y el rey pesa'],
  salto: ['Salto', 'Todas saltan de una casilla a otra'],
  peso: ['Golpe', 'Se levantan, caen a plomo y tiembla el tablero'],
  estela: ['Estela', 'Se deslizan dejando un rastro de luz'],
};
export const CAPTURES: Texts<CaptureStyle> = {
  anicos: ['Añicos', 'Se rompe en trozos que rebotan por el tablero'],
  polvo: ['Polvo', 'Se deshace de arriba abajo y se la lleva el viento'],
  portal: ['Portal', 'Un portal la arrastra girando bajo la casilla'],
  derribo: ['Derribo', 'Cae y resbala en la dirección del golpe'],
};
export const MATES: Texts<MateStyle> = {
  onda: ['Onda', 'Un anillo de luz levanta las figuras a su paso'],
  rayo: ['Rayo', 'Tres rayos fulminan al rey'],
  derrumbe: ['Derrumbe', 'Cae el rey y, detrás, todo su ejército'],
};
export const CAMERAS: Texts<CameraStyle> = {
  cine: ['De cine', 'Se acerca a cámara lenta en capturas, jaques y mates, y vuela al otro lado en cada turno'],
  giro: ['Solo el giro', 'Vuela al otro lado en cada turno, sin acercarse'],
  fija: ['Quieta', 'Siempre desde el mismo lado'],
};
