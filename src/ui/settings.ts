import { BOARDS, CAPTURES, MOVES } from '../board/effects.ts';
import type { BoardName, CaptureStyle, MoveStyle } from '../board/effects.ts';

export interface Settings {
  board: BoardName; move: MoveStyle; capture: CaptureStyle;
  /** Entre dos, girar el tablero hacia quien mueve. */
  flip: boolean;
  /** Lo último que se eligió al empezar una partida. */
  mode: 'rival' | 'duo'; side: 'w' | 'b' | 'random'; white: string; black: string; level: number; rated: boolean;
}
const MEMORY = 'jaque-ajustes';
const keys = <K extends string>(record: Readonly<Record<K, unknown>>): K[] => Object.keys(record) as K[];

export const settings: Settings = {
  board: 'papel', move: 'caracter', capture: 'corte', flip: true, mode: 'rival', side: 'w', white: '', black: '', level: 2, rated: false,
};
const OPTIONS: Readonly<Record<string, readonly string[]>> = {
  board: keys(BOARDS), move: keys(MOVES), capture: keys(CAPTURES), mode: ['rival', 'duo'], side: ['w', 'b', 'random'],
};

/** Lo guardado que sigue teniendo sentido: lo que ya no existe o está dañado se queda como de fábrica. */
export function valid(saved: Readonly<Record<string, unknown>>): Partial<Settings> {
  return Object.fromEntries(Object.entries(saved).filter(([key, value]) =>
    OPTIONS[key]?.includes(value as string) ?? (Object.hasOwn(settings, key) && typeof value === typeof settings[key as keyof Settings])));
}
try {
  Object.assign(settings, valid(JSON.parse(localStorage.getItem(MEMORY) ?? '{}') as Record<string, unknown>));
} catch { /* Sin memoria se empieza con lo de fábrica. */ }

export function remember(change: Partial<Settings>): void {
  Object.assign(settings, change);
  try { localStorage.setItem(MEMORY, JSON.stringify(settings)); } catch { /* Sin memoria también funciona. */ }
}

const button = (part: keyof Settings, value: string, body: string, kind: string): string =>
  `<button type="button" class="${kind}" data-set="${part}:${value}" aria-pressed="${settings[part] === value}">${body}</button>`;
const choices = <K extends string>(part: keyof Settings, texts: Readonly<Record<K, readonly [string, string]>>): string =>
  `<div class="list">${keys(texts).map((key) => button(part, key, `<b>${texts[key][0]}</b><small>${texts[key][1]}</small>`, 'choice')).join('')}</div>`;

export const flipHtml = (): string => `<label class="switch"><input type="checkbox" data-flip ${settings.flip ? 'checked' : ''} /><span>Girar el tablero en cada turno</span></label>`;

const link = (url: string, text: string): string => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;

export const settingsHtml = (): string => `<h3>Tablero</h3><div class="boards">${keys(BOARDS).map((key) => button('board', key, `<i data-board="${key}"></i><span>${BOARDS[key]}</span>`, 'swatch')).join('')}</div>
  ${matchMedia('(prefers-reduced-motion: reduce)').matches ? '<p>Tu dispositivo pide menos movimiento, así que las animaciones están apagadas.</p>' : ''}
  <h3>Al mover</h3>${choices('move', MOVES)}<h3>Al capturar</h3>${choices('capture', CAPTURES)}
  <h3>Entre dos</h3>${flipHtml()}
  <h3>Licencia</h3><p class="license">Jaque es software libre, con licencia ${link('stockfish/Copying.txt', 'GPLv3')}: aquí está ${link('https://github.com/FRANCISCO-BERMEJO-MELERO/Jaque', 'su código')}. Incluye ${link('https://github.com/nmrugg/stockfish.js', 'Stockfish')}, con la misma licencia, y la letra Barlow, con licencia ${link('fonts/OFL.txt', 'OFL')}.</p>`;
