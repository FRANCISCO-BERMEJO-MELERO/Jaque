import type { Color, Piece, PieceType } from '../rules/index.ts';

const BASE = '<path d="M23 89v-5q0-7 8-7h38q8 0 8 7v5z"/>';

/** Figuras propias, en un lienzo de 100 × 100. `line` marca los trazos interiores. */
const SHAPES: Readonly<Record<PieceType, string>> = {
  p: '<path d="M50 23a13 13 0 0 1 8 23h5v7h-7q1 14 13 24H31q12-10 13-24h-7v-7h5a13 13 0 0 1 8-23z"/>',
  n: '<path d="M39 22l3-11 10 8q24 6 25 33 0 14-4 25H33q-1-14 10-23 6-5 5-11-7 6-15 6l-6 7q-8 0-9-9 7-13 13-20 3-4 8-5z"/>'
    + '<path class="line" d="M56 28q11 7 11 25M39 32v1"/>',
  b: '<circle cx="50" cy="15" r="6"/>'
    + '<path d="M50 20q19 14 19 30 0 10-10 15 1 7 9 12H32q8-5 9-12-10-5-10-15 0-16 19-30z"/>'
    + '<path class="line" d="M50 34v16M42 42h16M41 65h18"/>',
  r: '<path d="M26 17h12v8h6v-8h12v8h6v-8h12v20l-9 8v24l7 8H28l7-8V45l-9-8z"/>'
    + '<path class="line" d="M35 45h30M35 69h30"/>',
  q: '<path d="M18 31l15 18 3-29 14 25 14-25 3 29 15-18-10 37 2 9H26l2-9z"/>'
    + '<circle cx="18" cy="29" r="5"/><circle cx="36" cy="18" r="5"/><circle cx="64" cy="18" r="5"/><circle cx="82" cy="29" r="5"/>'
    + '<path class="line" d="M29 66q21-6 42 0"/>',
  k: '<path d="M46 7h8v7h7v7h-7v9h-8v-9h-7v-7h7z"/>'
    + '<path d="M50 28q8 3 9 11 21-7 23 8 0 11-12 21v9H30v-9Q18 58 18 47q2-15 23-8 1-8 9-11z"/>'
    + '<path class="line" d="M50 41v22M31 67q19-6 38 0"/>',
};

export const PIECE_NAMES: Readonly<Record<PieceType, string>> = {
  p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey',
};

export function pieceName({ type, color }: Piece): string {
  const feminine = type === 'r' || type === 'q';
  const shade = color === 'w' ? (feminine ? 'blanca' : 'blanco') : feminine ? 'negra' : 'negro';
  return `${PIECE_NAMES[type]} ${shade}`;
}

export function pieceSvg(type: PieceType, color: Color): string {
  return `<svg class="figure figure-${color}" viewBox="0 0 100 100" aria-hidden="true">${SHAPES[type]}${BASE}</svg>`;
}
