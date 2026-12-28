import { FIGURES, HOURS, TILES } from '../scene/arenas.ts';
import type { ArenaName, FigureName, HourName, TileName } from '../scene/arenas.ts';
import { CAMERAS, CAPTURES, MATES, MOVES } from '../scene/effects.ts';
import type { CameraStyle, CaptureStyle, MateStyle, MoveStyle } from '../scene/effects.ts';
import type { Vec } from '../scene/math.ts';
import { SCENES, SCENE_NAMES } from './openings.ts';

/** «propia» deja lo que trae cada escenario. */
export interface Settings {
  arena: ArenaName; tiles: TileName | 'propia'; figures: FigureName | 'propia'; hour: HourName;
  move: MoveStyle; capture: CaptureStyle; mate: MateStyle; camera: CameraStyle; follow: boolean;
  /** Lo último que se eligió en el menú. */
  mode: 'rival' | 'duo'; side: 'w' | 'b' | 'random'; white: string; black: string; level: number; rated: boolean;
}
const MEMORY = 'jaque-ajustes';
const keys = <K extends string>(record: Readonly<Record<K, unknown>>): K[] => Object.keys(record) as K[];

export const settings: Settings = {
  arena: 'selva', tiles: 'propia', figures: 'propia', hour: 'propia', move: 'caracter', capture: 'anicos', mate: 'onda',
  camera: 'cine', follow: true, mode: 'rival', side: 'w', white: '', black: '', level: 2, rated: false,
};
const OPTIONS: Readonly<Record<string, readonly string[]>> = {
  arena: SCENE_NAMES, tiles: ['propia', ...keys(TILES)], figures: ['propia', ...keys(FIGURES)], hour: ['propia', ...keys(HOURS)],
  mode: ['rival', 'duo'], side: ['w', 'b', 'random'], move: keys(MOVES), capture: keys(CAPTURES), mate: keys(MATES), camera: keys(CAMERAS),
};
try {
  const saved = JSON.parse(localStorage.getItem(MEMORY) ?? '{}') as Record<string, unknown>;
  for (const [key, value] of Object.entries(saved)) {
    const known = OPTIONS[key]?.includes(value as string) ?? (key in settings && typeof value === typeof settings[key as keyof Settings]);
    if (known) Object.assign(settings, { [key]: value });
  }
} catch { /* Sin memoria se empieza con lo de fábrica. */ }

export function remember(change: Partial<Settings>): void {
  Object.assign(settings, change);
  try { localStorage.setItem(MEMORY, JSON.stringify(settings)); } catch { /* Sin memoria también funciona. */ }
}

const THUMBS = import.meta.glob<string>('../scene/thumbs/*.jpg', { eager: true, query: '?url', import: 'default' });
export const css = (color: Vec): string => `rgb(${color.map((c) => Math.round(255 * Math.min(1, c) ** (1 / 2.2))).join(' ')})`;
const button = (part: keyof Settings, value: string, body: string, kind: string): string =>
  `<button type="button" class="${kind}" data-set="${part}:${value}" aria-pressed="${settings[part] === value}">${body}</button>`;
const scene = (name: ArenaName): string => {
  const { opening, note, name: title } = SCENES[name];
  return button('arena', name, `<img src="${THUMBS[`../scene/thumbs/${name}.jpg`] ?? ''}" alt="" width="600" height="375" loading="lazy" />`
    + `<span><b>${title}</b><small>${opening ? `${opening.name}. ` : ''}${note}.</small></span>`, 'scene');
};
const choices = <K extends string>(part: keyof Settings, texts: Readonly<Record<K, readonly [string, string]>>): string =>
  `<div class="list">${keys(texts).map((key) => button(part, key, `<b>${texts[key][0]}</b><small>${texts[key][1]}</small>`, 'choice')).join('')}</div>`;
const own = (part: keyof Settings): string => button(part, 'propia', '<i class="own"></i><span>Como el escenario</span>', 'chip');

export type Tab = 'escenarios' | 'tablero' | 'efectos';
export const TABS: Readonly<Record<Tab, string>> = { escenarios: 'Escenarios', tablero: 'Tablero', efectos: 'Efectos' };

export const PANELS: Readonly<Record<Tab, () => string>> = {
  escenarios: () => `<label class="switch"><input type="checkbox" role="switch" data-follow ${settings.follow ? 'checked' : ''} /><span>Cambiar de escenario según la apertura que se juegue</span></label>
    <h3>De aperturas</h3><div class="scenes">${SCENE_NAMES.filter((name) => SCENES[name].opening).map(scene).join('')}</div>
    <h3>Libres</h3><div class="scenes">${SCENE_NAMES.filter((name) => !SCENES[name].opening).map(scene).join('')}</div>`,
  tablero: () => `<h3>Losetas</h3><div class="chips">${own('tiles')}${keys(TILES).map((key) =>
      button('tiles', key, `<i style="background:conic-gradient(${css(TILES[key].a)} 25%,${css(TILES[key].b)} 0 50%,${css(TILES[key].a)} 0 75%,${css(TILES[key].b)} 0)"></i><span>${TILES[key].name}</span>`, 'chip')).join('')}</div>
    <h3>Figuras</h3><div class="chips">${own('figures')}${keys(FIGURES).map((key) =>
      button('figures', key, `<i style="background:linear-gradient(90deg,${css(FIGURES[key].w.color)} 44%,${css(FIGURES[key].metal)} 0 56%,${css(FIGURES[key].b.color)} 0)"></i><span>${FIGURES[key].name}</span>`, 'chip')).join('')}</div>
    <h3>Luz</h3><div class="chips">${own('hour')}${keys(HOURS).map((key) =>
      button('hour', key, `<i style="background:linear-gradient(${css(HOURS[key].light.fog)},${{ dia: '#ffe9a8', tarde: '#ff9a5a', noche: '#5a78c8' }[key]})"></i><span>${HOURS[key].name}</span>`, 'chip')).join('')}</div>`,
  efectos: () => `${matchMedia('(prefers-reduced-motion: reduce)').matches ? '<p>Tu dispositivo pide menos movimiento, así que las animaciones están apagadas.</p>' : ''}
    <h3>Cámara</h3>${choices('camera', CAMERAS)}<h3>Al mover</h3>${choices('move', MOVES)}<h3>Al capturar</h3>${choices('capture', CAPTURES)}<h3>Al dar mate</h3>${choices('mate', MATES)}`,
};
