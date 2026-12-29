/** Lo que se elige en «Personalizar»: nombre y descripción. Los colores de cada tablero están en styles.css. */
export const BOARDS = {
  papel: 'Papel', tinta: 'Tinta', rayado: 'Imprenta', madera: 'Madera', verde: 'Torneo', azul: 'Pizarra',
} as const;

export const MOVES = {
  caracter: ['Cada una a su manera', 'El caballo salta, la torre embiste y la dama deja estela'],
  desliza: ['Deslizarse', 'Todas van rectas a su casilla'],
  salto: ['Saltar', 'Todas se levantan y caen'],
  nada: ['Sin animación', 'Aparecen en su sitio'],
} as const;

export const CAPTURES = {
  corte: ['Partirse', 'La figura se abre en dos mitades'],
  vuelo: ['Salir volando', 'El golpe la saca del tablero'],
  anicos: ['Hacerse añicos', 'Se rompe en trozos'],
  nada: ['Desvanecerse', 'Se va sin ruido'],
} as const;

export type BoardName = keyof typeof BOARDS;
export type MoveStyle = keyof typeof MOVES;
export type CaptureStyle = keyof typeof CAPTURES;
