import type { Color, Move, Piece, PieceType, Position } from '../rules/index.ts';

export const PIECE_NAMES: Readonly<Record<PieceType, string>> = {
  p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey',
};

export function pieceName({ type, color }: Piece): string {
  const feminine = type === 'r' || type === 'q';
  const shade = color === 'w' ? (feminine ? 'blanca' : 'blanco') : feminine ? 'negra' : 'negro';
  return `${PIECE_NAMES[type]} ${shade}`;
}

/** Una figura plana. Los dibujos los añade main.ts a la página, a partir de scene/flat.ts. */
export const figureHtml = (type: PieceType, color: Color): string =>
  `<svg class="figure" aria-hidden="true"><use href="#${color}${type}" /></svg>`;

/** Una figura en su casilla. Va sobre el color contrario al suyo, para que destaque. */
export const squareHtml = (type: PieceType, color: Color): string =>
  `<span class="square ${color === 'b' ? 'light' : ''}">${figureHtml(type, color)}</span>`;

/** Un diagrama visto desde un color, con la última jugada marcada. */
export function diagramHtml({ board }: Position, last: Move | undefined, near: Color): string {
  return Array.from({ length: 64 }, (_, i) => {
    const [row, column] = near === 'w' ? [7 - (i >> 3), i & 7] : [i >> 3, 7 - (i & 7)];
    const square = row * 8 + column;
    const piece = board[square];
    const kind = [(row + column) % 2 ? '' : 'dark', last && (square === last.from || square === last.to) ? 'last' : ''].join(' ');
    const [rank, file] = [i % 8 === 0 ? `<b>${row + 1}</b>` : '', i > 55 ? `<em>${'abcdefgh'[column]}</em>` : ''];
    return `<i class="${kind}">${rank}${file}${piece ? figureHtml(piece.type, piece.color) : ''}</i>`;
  }).join('');
}

/** Los dibujos de los botones están al principio de index.html. */
export const iconHtml = (name: string): string => `<svg class="icon" aria-hidden="true"><use href="#i-${name}" /></svg>`;
