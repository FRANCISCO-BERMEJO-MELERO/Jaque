/** Las figuras, dibujadas en un cuadro de 100 × 100. */
interface Drawing { readonly shape: string; /** Trazos interiores. */ readonly lines: string }

const DRAWINGS: Readonly<Record<string, Drawing>> = {
  p: { shape: 'M50 17a14 14 0 0 1 8.6 25c3.400 1 5.900 3 6.900 6.500h-7.500c1 11 5 18 14 24.500 4 3 6 6 6 12H22c0-6 2-9 6-12 9-6.500 13-13.500 14-24.500h-7.500c1-3.500 3.500-5.500 6.900-6.500A14 14 0 0 1 50 17z', lines: '' },
  r: { shape: 'M23 17h13v8h8v-8h12v8h8v-8h13v20l-9 8 3 27 8 5v8H21v-8l8-5 3-27-9-8z', lines: 'M33 45h34M30 72h40' },
  n: { shape: 'M41 20l3-11 10 9c19 4 31 19 31 42 0 9-2 17-4 25H29c0-13 6-19 14-27 4-4 5-7 5-11-5 5-11 6-16 8-5 2-6 8-11 8-6 0-11-5-10-11 1-7 7-11 10-19 3-8 10-12 20-13z', lines: 'M60 29c9 6 13 16 13 30M33 34l5-2M18 51l3-2' },
  b: { shape: 'M50 8a6 6 0 0 1 4 10.500c13 9 19 20 19 30 0 8-4 13-9 17l2 6c9 1 15 5 16 13.500H18c1-8.500 7-12.500 16-13.500l2-6c-5-4-9-9-9-17 0-10 6-21 19-30A6 6 0 0 1 50 8z', lines: 'M50 34v18M41 43h18M36 65h28' },
  q: { shape: 'M14 21a5.500 5.500 0 0 1 3.500 9.800L30 50l1.500-27.500a5.500 5.500 0 1 1 5.500-.6L45 46l2.500-27.600a5.500 5.500 0 1 1 5 0L55 46l8-24.100a5.500 5.500 0 1 1 5.500.6L70 50l12.500-19.200A5.500 5.500 0 1 1 87 32l-9 33 1 7c3 2 5 6 5 13H16c0-7 2-11 5-13l1-7-9-33a5.500 5.500 0 0 1 1-11z', lines: 'M24 63c16-5 36-5 52 0M23 74c17-4 37-4 54 0' },
  k: { shape: 'M46 6h8v7h8v8h-8v11c4-4 9-6 16-6 11 0 19 8 19 18 0 9-6 16-12 22v7c4 2 6 6 6 12H17c0-6 2-10 6-12v-7c-6-6-12-13-12-22 0-10 8-18 19-18 7 0 12 2 16 6V21h-8v-8h8z', lines: 'M50 38v24M24 66c16-6 36-6 52 0M25 75c16-4 34-4 50 0' },
};

const LIGHT = '#fffdf8';
const DARK = '#1b1b1b';

/**
 * Los símbolos de SVG que se ponen en la página con «use». «wq» es la dama blanca y «bq», la negra.
 * «q» es solo su silueta: toma el color del texto y dibuja los trazos con el del fondo, `--bg`.
 */
export const symbols = (): string => Object.entries(DRAWINGS).map(([kind, { shape, lines }]) => {
  const piece = (color: string, fill: string, other: string): string =>
    `<symbol id="${color}${kind}" viewBox="0 0 100 100"><g stroke-linejoin="round" stroke-linecap="round">`
    // Las negras llevan un filo claro para que no se pierdan en las casillas oscuras.
    + (color === 'b' ? `<path d="${shape}" fill="none" stroke="${LIGHT}" stroke-width="8"/>` : '')
    + `<path d="${shape}" fill="${fill}" stroke="${DARK}" stroke-width="${color === 'b' ? 3 : 5}"/><path d="${lines}" fill="none" stroke="${other}" stroke-width="3.6"/></g></symbol>`;
  return `${piece('w', LIGHT, DARK)}${piece('b', DARK, LIGHT)}`
    + `<symbol id="${kind}" viewBox="0 0 100 100"><path d="${shape}" fill="currentColor"/><path d="${lines}" fill="none" style="stroke:var(--bg)" stroke-width="3" stroke-linecap="round"/></symbol>`;
}).join('');
