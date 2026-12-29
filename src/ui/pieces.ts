import type { Color, Piece, PieceType } from '../rules/index.ts';

export const PIECE_NAMES: Readonly<Record<PieceType, string>> = {
  p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey',
};

export function pieceName({ type, color }: Piece): string {
  const feminine = type === 'r' || type === 'q';
  const shade = color === 'w' ? (feminine ? 'blanca' : 'blanco') : feminine ? 'negra' : 'negro';
  return `${PIECE_NAMES[type]} ${shade}`;
}

/** Una figura con su color. Los dibujos los añade main.ts a la página, a partir de board/drawings.ts. */
export const figureHtml = (type: PieceType, color: Color): string =>
  `<svg class="figure" aria-hidden="true"><use href="#${color}${type}" /></svg>`;

/** La silueta de una figura, del color del texto. */
export const shadeHtml = (type: PieceType): string => `<svg class="shade" aria-hidden="true"><use href="#${type}" /></svg>`;

/** Los dibujos de los botones están al principio de index.html. */
export const iconHtml = (name: string): string => `<svg class="icon" aria-hidden="true"><use href="#i-${name}" /></svg>`;
