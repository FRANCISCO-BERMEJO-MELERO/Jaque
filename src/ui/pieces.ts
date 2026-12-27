import type { Color, Piece, PieceType } from '../rules/index.ts';

export const PIECE_NAMES: Readonly<Record<PieceType, string>> = {
  p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey',
};

export function pieceName({ type, color }: Piece): string {
  const feminine = type === 'r' || type === 'q';
  const shade = color === 'w' ? (feminine ? 'blanca' : 'blanco') : feminine ? 'negra' : 'negro';
  return `${PIECE_NAMES[type]} ${shade}`;
}

/** La figura se pinta con CSS; las imágenes salen de tools/render-figures.ts. */
export const figureHtml = (type: PieceType, color: Color): string =>
  `<span class="figure ${color}${type}" aria-hidden="true"></span>`;

/** Una figura en su casilla. Va sobre el color contrario al suyo, para que destaque. */
export const squareHtml = (type: PieceType, color: Color): string =>
  `<span class="square ${color === 'b' ? 'light' : ''}">${figureHtml(type, color)}</span>`;

/** Los dibujos de los botones están al principio de index.html. */
export const iconHtml = (name: string): string => `<svg class="icon" aria-hidden="true"><use href="#i-${name}" /></svg>`;
