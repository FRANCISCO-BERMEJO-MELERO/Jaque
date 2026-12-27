/// <reference types="vite/client" />
import { Game, parseSan, positionKey } from '../src/rules/index.ts';
import type { Move } from '../src/rules/index.ts';
import { ARENAS, FIGURES, HOURS, TILES } from './arenas.ts';
import type { Arena, ArenaName, FigureName, HourName, TileName } from './arenas.ts';
import type { Vec } from './math.ts';
import { Renderer } from './renderer.ts';
import { Stage, calm } from './stage.ts';
import type { CaptureStyle, MateStyle, MoveStyle } from './stage.ts';

type Texts<K extends string> = Readonly<Record<K, readonly [name: string, note: string]>>;
const MOVES: Texts<MoveStyle> = {
  caracter: ['Con carácter', 'El caballo salta, la torre embiste, el alfil se inclina, la dama deja estela y el rey pesa'],
  salto: ['Salto', 'Todas saltan de una casilla a otra'],
  peso: ['Golpe', 'Se levantan, caen a plomo y tiembla el tablero'],
  estela: ['Estela', 'Se deslizan dejando un rastro de luz'],
};
const CAPTURES: Texts<CaptureStyle> = {
  anicos: ['Añicos', 'Se rompe en trozos que rebotan por el tablero'],
  polvo: ['Polvo', 'Se deshace de arriba abajo y se la lleva el viento'],
  portal: ['Portal', 'Un portal la arrastra girando bajo la casilla'],
  derribo: ['Derribo', 'Cae y resbala en la dirección del golpe'],
};
const MATES: Texts<MateStyle> = {
  onda: ['Onda', 'Un anillo de luz levanta las figuras a su paso'],
  rayo: ['Rayo', 'Tres rayos fulminan al rey'],
  derrumbe: ['Derrumbe', 'Cae el rey y, detrás, todo su ejército'],
};

const arenas: Readonly<Record<ArenaName, Arena>> = ARENAS;
const keys = <K extends string>(record: Readonly<Record<K, unknown>>): K[] => Object.keys(record) as K[];
const THEMED = keys(arenas).filter((name) => arenas[name].opening);
const FREE = keys(arenas).filter((name) => !arenas[name].opening);
const THUMBS = import.meta.glob<string>('./thumbs/*.jpg', { eager: true, query: '?url', import: 'default' });
const find = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** «propia» deja lo que trae cada escenario. */
interface State {
  arena: ArenaName; tiles: TileName | 'propia'; figures: FigureName | 'propia'; hour: HourName;
  move: MoveStyle; capture: CaptureStyle; mate: MateStyle; follow: boolean;
}
const state: State = { arena: 'patio', tiles: 'propia', figures: 'propia', hour: 'propia', move: 'caracter', capture: 'anicos', mate: 'onda', follow: true };
const MEMORY = 'jaque-propuestas';
try {
  const saved = JSON.parse(localStorage.getItem(MEMORY) || '{}') as Partial<State>;
  const valid: Readonly<Record<string, readonly string[]>> = {
    arena: keys(arenas), tiles: ['propia', ...keys(TILES)], figures: ['propia', ...keys(FIGURES)], hour: ['propia', ...keys(HOURS)],
    move: keys(MOVES), capture: keys(CAPTURES), mate: keys(MATES),
  };
  for (const [key, options] of Object.entries(valid)) {
    const value = saved[key as keyof State];
    if (typeof value === 'string' && options.includes(value)) Object.assign(state, { [key]: value });
  }
  if (typeof saved.follow === 'boolean') state.follow = saved.follow;
} catch { /* Sin memoria se empieza con lo de fábrica. */ }

let stage: Stage;
let shown: ArenaName | null = null;
let game = new Game();
let tour = 0;

// Partida

const byKey = new Map(THEMED.map((name) => [positionKey(Game.replay(arenas[name].opening!.line.split(' ')).position), name]));
const currentOpening = (): ArenaName | undefined => game.positions.map((position) => byKey.get(positionKey(position))).findLast(Boolean);

function showArena(name: ArenaName): void {
  dress(name);
  if (name === shown) return;
  stage.renderer.setArena(name, shown !== null && !calm());
  if (shown === null) stage.sweep();
  shown = name;
}

function dress(name: ArenaName): void {
  const { renderer } = stage;
  renderer.tiles = state.tiles === 'propia' ? arenas[name].tiles : state.tiles;
  renderer.figures = state.figures === 'propia' ? arenas[name].figures : state.figures;
  if (renderer.hour !== state.hour) renderer.refreshShadows();
  renderer.hour = state.hour;
  Object.assign(stage, { move: state.move, capture: state.capture, mate: state.mate });
}

function describe(): void {
  const opening = currentOpening();
  const { status, position } = game;
  find('title').textContent = opening ? arenas[opening].opening!.name : arenas[shown ?? state.arena].name;
  find('turn').textContent = status.kind === 'checkmate' ? 'Jaque mate'
    : status.kind === 'draw' ? 'Tablas'
    : `${status.check ? 'Jaque. ' : ''}Juegan ${position.turn === 'w' ? 'blancas' : 'negras'}`;
}

async function play(move: Move, dropped = false): Promise<void> {
  game.play(move);
  const { status } = game;
  const opening = currentOpening();
  describe();
  await stage.play(move, status.kind === 'playing', dropped);
  if (state.follow && opening && opening !== shown) {
    showArena(opening);
    describe();
  }
  if (status.kind === 'checkmate') await stage.finish(status.winner === 'w' ? 'b' : 'w');
}

function start(next: Game, entrance: boolean): void {
  game = next;
  stage.set(game.position, game.moves.at(-1) ?? null, game.status.kind === 'playing', entrance);
  describe();
}

/** Juega sola una línea hasta que alguien toque el tablero o pida otra muestra. */
async function demo(line: string, from: Game, entrance = false): Promise<void> {
  const mine = ++tour;
  start(from, entrance);
  await wait(entrance ? 1700 : 550);
  for (const san of line.split(' ')) {
    if (tour !== mine) return;
    await play(parseSan(game.position, san));
    await wait(340);
  }
}
const demoOpening = (): Promise<void> => {
  const { opening } = arenas[state.arena];
  return demo(opening ? `${opening.line} ${opening.rest}` : 'Nf3 d5 g3 c5 Bg2 Nc6 O-O e5', new Game(), true);
};
const demoCapture = (): Promise<void> =>
  demo('Bxf7+ Kxf7 Nxe5+ Nxe5 d4 Nxe4 Nxe4 Bxd4 Qxd4', new Game('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5'));
const demoMate = (): Promise<void> => demo('Qxf7#', Game.replay('e4 e5 Bc4 Nc6 Qh5 Nf6'.split(' ')));

// Panel

type Tab = 'aperturas' | 'libres' | 'personalizar';
const TABS: Readonly<Record<Tab, string>> = { aperturas: 'Aperturas', libres: 'Libres', personalizar: 'Personalizar' };
let tab: Tab = arenas[state.arena].opening ? 'aperturas' : 'libres';

const css = (color: Vec): string => `rgb(${color.map((c) => Math.round(255 * Math.min(1, c) ** (1 / 2.2))).join(' ')})`;
const button = (action: string, pressed: boolean, body: string, kind: string): string =>
  `<button type="button" class="${kind}" data-do="${action}" aria-pressed="${pressed}">${body}</button>`;
const scene = (name: ArenaName): string => button(`arena:${name}`, name === state.arena,
  `<img src="${THUMBS[`./thumbs/${name}.jpg`] ?? ''}" alt="" width="480" height="300" loading="lazy" /><span><b>${arenas[name].opening?.name ?? arenas[name].name}</b><small>${arenas[name].opening ? `${arenas[name].name}. ` : ''}${arenas[name].note}.</small></span>`, 'scene');
const choices = <K extends string>(part: string, texts: Texts<K>, current: string): string =>
  `<div class="list">${keys(texts).map((key) => button(`${part}:${key}`, key === current, `<b>${texts[key][0]}</b><small>${texts[key][1]}</small>`, 'choice')).join('')}</div>`;
const own = (part: string, current: string): string => button(`${part}:propia`, current === 'propia', '<i class="own"></i><span>Como el escenario</span>', 'chip');

const PANELS: Readonly<Record<Tab, () => string>> = {
  aperturas: () => `<label class="switch"><input type="checkbox" id="follow" ${state.follow ? 'checked' : ''} /><span>Cambiar de escenario según la apertura que se juegue</span></label>
    <div class="scenes">${THEMED.map(scene).join('')}</div>`,
  libres: () => `<div class="scenes">${FREE.map(scene).join('')}</div>`,
  personalizar: () => `<h2>Losetas</h2><div class="chips">${own('tiles', state.tiles)}${keys(TILES).map((key) =>
      button(`tiles:${key}`, key === state.tiles, `<i style="background:conic-gradient(${css(TILES[key].a)} 25%,${css(TILES[key].b)} 0 50%,${css(TILES[key].a)} 0 75%,${css(TILES[key].b)} 0)"></i><span>${TILES[key].name}</span>`, 'chip')).join('')}</div>
    <h2>Figuras</h2><div class="chips">${own('figures', state.figures)}${keys(FIGURES).map((key) =>
      button(`figures:${key}`, key === state.figures, `<i style="background:linear-gradient(90deg,${css(FIGURES[key].w.color)} 44%,${css(FIGURES[key].metal)} 0 56%,${css(FIGURES[key].b.color)} 0)"></i><span>${FIGURES[key].name}</span>`, 'chip')).join('')}</div>
    <h2>Luz</h2><div class="chips">${own('hour', state.hour)}${keys(HOURS).map((key) =>
      button(`hour:${key}`, key === state.hour, `<i style="background:linear-gradient(${css(HOURS[key].light.fog)},${{ dia: '#ffe9a8', tarde: '#ff9a5a', noche: '#5a78c8' }[key]})"></i><span>${HOURS[key].name}</span>`, 'chip')).join('')}</div>
    <h2>Al mover</h2>${choices('move', MOVES, state.move)}<h2>Al capturar</h2>${choices('capture', CAPTURES, state.capture)}<h2>Al dar mate</h2>${choices('mate', MATES, state.mate)}
    ${calm() ? '<p>Tu dispositivo pide menos movimiento, así que las animaciones están apagadas.</p>' : ''}`,
};

const summary = (): string => {
  const { tiles, figures, hour } = state;
  return `Escenario: ${arenas[state.arena].name}. Losetas: ${tiles === 'propia' ? 'las suyas' : TILES[tiles].name}. Figuras: ${figures === 'propia' ? 'las suyas' : FIGURES[figures].name}. `
    + `Luz: ${hour === 'propia' ? 'la suya' : HOURS[hour].name}. Mover: ${MOVES[state.move][0]}. Capturar: ${CAPTURES[state.capture][0]}. Mate: ${MATES[state.mate][0]}. `
    + `Cambio por apertura: ${state.follow ? 'sí' : 'no'}.`;
};

function render(): void {
  find('tabs').innerHTML = keys(TABS).map((key) =>
    `<button type="button" role="tab" id="tab-${key}" data-tab="${key}" aria-controls="options" aria-selected="${key === tab}">${TABS[key]}</button>`).join('');
  const options = find('options');
  const { scrollTop } = options;
  options.innerHTML = PANELS[tab]();
  options.setAttribute('aria-labelledby', `tab-${tab}`);
  options.scrollTop = scrollTop;
  find('choice').textContent = summary();
  try { localStorage.setItem(MEMORY, JSON.stringify(state)); } catch { /* Sin memoria también funciona. */ }
}

function listen(): void {
  find('tabs').addEventListener('click', (event) => {
    const next = (event.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab as Tab | undefined;
    if (!next) return;
    tab = next;
    render();
    find('options').scrollTop = 0;
    find(`tab-${tab}`).focus({ preventScroll: true });
  });
  find('options').addEventListener('change', (event) => {
    if ((event.target as HTMLElement).id !== 'follow') return;
    state.follow = (event.target as HTMLInputElement).checked;
    render();
    find('follow').focus();
  });
  find('options').addEventListener('click', (event) => {
    const action = (event.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
    if (!action) return;
    const [part = '', value] = action.split(':');
    Object.assign(state, { [part]: value });
    render();
    document.querySelector<HTMLElement>(`[data-do="${action}"]`)?.focus({ preventScroll: true });
    showArena(part === 'arena' ? state.arena : shown ?? state.arena);
    if (part === 'arena') void demoOpening();
    if (part === 'move' || part === 'capture') void demoCapture();
    if (part === 'mate') void demoMate();
  });
  find('demo-opening').addEventListener('click', () => void demoOpening());
  find('demo-capture').addEventListener('click', () => void demoCapture());
  find('demo-mate').addEventListener('click', () => void demoMate());
  find('reset').addEventListener('click', () => {
    tour++;
    showArena(state.arena);
    start(new Game(), true);
  });
  let top = false;
  find('camera').addEventListener('click', () => {
    top = !top;
    stage.view(top);
    find('camera').textContent = top ? 'Ver en perspectiva' : 'Ver desde arriba';
  });
  find('copy').addEventListener('click', async () => {
    const copy = find('copy');
    try {
      await navigator.clipboard.writeText(summary());
      copy.textContent = 'Copiado';
    } catch {
      getSelection()?.selectAllChildren(find('choice'));
      copy.textContent = 'Texto seleccionado: cópialo';
    }
    setTimeout(() => { copy.textContent = 'Copiar mi elección'; }, 2200);
  });
}

try {
  render();
  const response = await fetch(`${import.meta.env.BASE_URL}figures.bin`);
  if (!response.ok) throw new Error('No se han podido cargar las figuras');
  stage = new Stage(new Renderer(find<HTMLCanvasElement>('arena'), await response.arrayBuffer()), (move, dropped) => void play(move, dropped), () => { tour++; });
  listen();
  showArena(state.arena);
  find('loading').remove();
  void demoOpening();
} catch (error) {
  find('loading').textContent = `No se puede mostrar el escenario: ${error instanceof Error ? error.message : 'error desconocido'}.`;
}
