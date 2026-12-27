/// <reference types="vite/client" />
import { LEVELS, hint, isLevel, rivalMove } from '../engine/rival.ts';
import type { Level } from '../engine/rival.ts';
import { Stockfish } from '../engine/stockfish.ts';
import { createGame, describeResult, openGame, resign, undoCount, updateGame } from '../games/record.ts';
import type { NewGame, Result, SavedGame } from '../games/record.ts';
import { deleteGame, listGames, saveGame } from '../games/store.ts';
import { Game, formatFen, opposite, parseSan, parseUci, squareName, toUci } from '../rules/index.ts';
import type { Color, Move, PieceType, Square } from '../rules/index.ts';
import { TILES } from '../scene/arenas.ts';
import type { ArenaName } from '../scene/arenas.ts';
import { Renderer } from '../scene/renderer.ts';
import { Stage, calm } from '../scene/stage.ts';
import type { Spot } from '../scene/stage.ts';
import { capturedBy, materialLead } from './material.ts';
import { SCENES, openingScene } from './openings.ts';
import { PIECE_NAMES, figureHtml, iconHtml, pieceName, squareHtml } from './pieces.ts';
import { PANELS, TABS, css, remember, settings } from './settings.ts';
import type { Settings, Tab } from './settings.ts';

const BASE = import.meta.env.BASE_URL;
const SIDES: Readonly<Record<Color, string>> = { w: 'blancas', b: 'negras' };
/** La figura de cada nivel: cuanto más vale, más fuerte juega. */
const LEVEL_PIECES: Readonly<Record<Level, PieceType>> = { 1: 'p', 2: 'n', 3: 'b', 4: 'r', 5: 'q' };
const find = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
/** Cambia el texto de un botón sin tocar su dibujo. */
const label = (id: string, text: string): void => { find(id).querySelector('span')!.textContent = text; };
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const capital = (text: string): string => text[0]!.toUpperCase() + text.slice(1);
const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

const engine = new Stockfish(() => new Worker(`${BASE}stockfish/stockfish-19-lite-single.js`));
let stage: Stage;
let shown: ArenaName | null = null;

// Partida en pantalla

let saved: SavedGame | null = null;
let game = new Game();
/** Jugadas que se ven al repetir una partida; null mientras se juega. */
let replay: number | null = null;
/** Cambia al jugar, deshacer o salir: lo que estuviera esperando deja de valer. */
let turn = 0;
let search: AbortController | null = null;
let since = 0;
let clue: Move | null = null;
/** Victorias seguidas de esta sesión entre las mismas dos personas. */
let tally: Record<string, number> = {};

const over = (): boolean => saved?.result != null;
const isRival = (color: Color): boolean => saved?.mode === 'rival' && color !== saved.color;
const seat = (): Color => (saved?.mode === 'duo' && settings.camera !== 'fija' && replay === null && !over() ? game.position.turn : saved?.color ?? 'w');

function showArena(name: ArenaName): void {
  dress(name);
  if (name === shown) return;
  stage.renderer.setArena(name, shown !== null && !calm());
  shown = name;
}

function dress(name: ArenaName): void {
  const { renderer } = stage;
  renderer.tiles = settings.tiles === 'propia' ? SCENES[name].tiles : settings.tiles;
  renderer.figures = settings.figures === 'propia' ? SCENES[name].figures : settings.figures;
  if (renderer.hour !== settings.hour) renderer.refreshShadows();
  renderer.hour = settings.hour;
  // Las casillas de los menús llevan los colores de las losetas.
  document.body.style.setProperty('--tile-a', css(TILES[renderer.tiles].a));
  document.body.style.setProperty('--tile-b', css(TILES[renderer.tiles].b));
  Object.assign(stage, { move: settings.move, capture: settings.capture, mate: settings.mate, camera: settings.camera });
}

const arenaOf = (current: Game): ArenaName => (settings.follow ? openingScene(current) : undefined) ?? settings.arena;

async function store(): Promise<void> {
  if (!saved) return;
  try {
    await saveGame(saved);
  } catch {
    say('No se ha podido guardar la partida en este navegador');
  }
}

function leave(): void {
  turn++;
  search?.abort();
  search = null;
  clue = null;
}

/** Pone una partida en pantalla, a punto para seguir jugando o para repetirla. */
function enter(next: SavedGame, entrance: boolean): void {
  leave();
  saved = next;
  game = openGame(next);
  replay = next.result ? game.moves.length : null;
  since = performance.now();
  stage.active = true;
  show('play');
  showArena(arenaOf(game));
  stage.set(game.position, game.moves.at(-1) ?? null, canPlay(), entrance);
  void stage.arrive(seat());
  refresh();
  if (entrance) void caption(next.mode === 'duo' ? `${next.names.w} contra ${next.names.b}` : `Nivel ${LEVELS[next.level!].name}`);
  void think();
}

function begin(options: NewGame): void {
  enter(createGame(options), true);
  void store();
  void navigator.storage?.persist?.();
}

const canPlay = (): boolean => replay === null && !over() && !isRival(game.position.turn);

async function play(move: Move, dropped = false): Promise<void> {
  if (!saved || over()) return;
  leave();
  const mine = turn;
  const mover = game.position.turn;
  game.play(move);
  const now = performance.now();
  saved = updateGame(saved, game, now - since);
  since = now;
  void store();
  refresh();
  await stage.play(move, { playable: canPlay(), dropped });
  if (mine !== turn) return;

  const { result } = saved;
  if (result) return finish(result, mover);
  const scene = settings.follow ? openingScene(game) : undefined;
  if (scene && scene !== shown) {
    showArena(scene);
    void caption(SCENES[scene].opening!.name);
  } else if (saved.mode === 'duo' && settings.camera !== 'fija') void caption(`Turno de ${saved.names[game.position.turn]}`);
  const landed = stage.sit(seat());
  void think();
  await landed;
}

async function finish(result: Result, mover: Color): Promise<void> {
  const mine = turn;
  if (!saved) return;
  if (saved.mode === 'duo') {
    const key = result.winner ? saved.names[result.winner] : '';
    if (key) tally = { ...tally, [key]: (tally[key] ?? 0) + 1 };
  }
  if (result.reason === 'checkmate') {
    void caption('Jaque mate');
    await stage.finish(opposite(mover));
  } else await stage.sit(saved.mode === 'duo' ? 'w' : saved.color);
  if (mine !== turn || !saved) return;
  const { title, detail } = describeResult(result, saved.names);
  const { names } = saved;
  const score = saved.mode === 'duo' ? `<p class="score">${[names.w, names.b].map((name) => `<span>${escape(name)} <b>${tally[name] ?? 0}</b></span>`).join('')}</p>` : '';
  const winners: Color[] = result.winner ? [result.winner] : ['w', 'b'];
  const answer = await ask(`<div class="podium">${winners.map((color) => squareHtml('k', color)).join('')}</div><h2>${escape(title)}</h2><p>${capital(detail)}, en ${plural(Math.ceil(game.moves.length / 2), 'jugada', 'jugadas')}.</p>${score}`,
    { rematch: 'Revancha', review: 'Repetir la partida', menu: 'Menú' }, 'ending');
  if (mine !== turn || !saved) return;
  if (answer === 'rematch') {
    // En la revancha se cambian los colores.
    begin({ mode: saved.mode, level: saved.level, color: opposite(saved.color), names: { w: saved.names.b, b: saved.names.w } });
  } else if (answer === 'menu') home();
  else {
    replay = game.moves.length;
    stage.set(game.position, game.moves.at(-1) ?? null, false);
    void stage.sit(seat());
    refresh();
  }
}

/** Si le toca a la máquina, busca su respuesta y la juega. */
async function think(): Promise<void> {
  if (!saved || over() || replay !== null || !isRival(game.position.turn)) return;
  const mine = turn;
  const current = new AbortController();
  search = current;
  refresh();
  try {
    const [uci] = await Promise.all([rivalMove(engine, saved.level!, line(), current.signal), wait(700)]);
    if (mine !== turn) return;
    // Que la cámara termine su plano antes de que responda.
    while (stage.filming && mine === turn) await wait(60);
    if (mine === turn) await play(parseUci(game.position, uci));
  } catch {
    if (mine !== turn) return;
    search = null;
    refresh();
    const answer = await ask('<h2>El rival no responde</h2><p>Stockfish no ha podido arrancar. La partida está guardada.</p>', { retry: 'Reintentar', menu: 'Menú' });
    if (mine !== turn) return;
    if (answer === 'menu') home();
    else void think();
  }
}
const line = (): { startFen: string; moves: string[] } => ({ startFen: saved!.startFen, moves: game.moves.map(toUci) });

function undo(): void {
  if (!saved || replay !== null) return;
  const count = undoCount(saved, game);
  if (count === 0) return;
  leave();
  for (let i = 0; i < count; i++) game.undo();
  saved = updateGame(saved, game);
  since = performance.now();
  void store();
  stage.go(game.position, game.moves.at(-1) ?? null, canPlay());
  void stage.sit(seat());
  refresh();
}

/** La primera vez señala la figura; la segunda, también la casilla. */
async function help(): Promise<void> {
  if (!canPlay()) return;
  if (clue) {
    stage.hint(clue.from, clue.to);
    return;
  }
  const mine = turn;
  const current = new AbortController();
  search = current;
  refresh();
  try {
    const move = parseUci(game.position, await hint(engine, line(), current.signal));
    if (mine !== turn) return;
    clue = move;
    stage.hint(move.from);
  } catch {
    if (mine === turn) say('No se ha podido calcular la pista');
  }
  if (mine !== turn) return;
  search = null;
  refresh();
}

async function giveUp(kind: 'resign' | 'draw'): Promise<void> {
  if (!saved || over() || replay !== null) return;
  const mine = turn;
  const loser = saved.mode === 'duo' ? game.position.turn : saved.color;
  const answer = kind === 'resign'
    ? await ask(`<h2>¿Abandona ${escape(saved.names[loser])}?</h2><p>La partida contará como perdida.</p>`, { yes: 'Abandonar', no: 'Seguir jugando' })
    : await ask(`<h2>¿Tablas?</h2><p>${escape(saved.names[loser])} propone tablas. ${escape(saved.names[opposite(loser)])}, ¿las aceptas?</p>`, { yes: 'Aceptar', no: 'Seguir jugando' });
  if (answer !== 'yes' || mine !== turn || !saved) return;
  leave();
  const result: Result = kind === 'resign' ? resign(loser) : { winner: null, reason: 'agreement' };
  saved = { ...saved, result };
  void store();
  refresh();
  await finish(result, game.position.turn);
}

// Repetición

let playing = 0;
async function seek(to: number, animated = false): Promise<void> {
  if (replay === null) return;
  const from = replay;
  replay = Math.max(0, Math.min(game.moves.length, to));
  const position = game.positions[replay]!;
  refresh();
  if (replay === from + 1) await stage.play(game.moves[from]!, { playable: false, plain: !animated });
  else if (replay !== from) stage.go(position, game.moves[replay - 1] ?? null, false);
}

async function autoplay(): Promise<void> {
  const mine = ++playing;
  if (replay === game.moves.length) await seek(0);
  refresh();
  await wait(500);
  while (mine === playing && replay !== null && replay < game.moves.length) {
    await seek(replay + 1, true);
    if (mine !== playing || replay === null) return;
    await stage.sit(seat());
    await wait(350);
  }
  if (mine === playing) stop();
}
function stop(): void {
  playing++;
  document.body.classList.remove('playing');
  if (replay !== null) refresh();
}

function branch(): void {
  if (!saved || replay === null) return;
  const position = game.positions[replay]!;
  const { mode, color, level, names } = saved;
  begin({ mode, color, level, names, startFen: formatFen(position) });
}

// Marcador y controles

function plate(id: string, color: Color): void {
  const element = find(id);
  const view = replay === null ? game : Game.replay(game.notation('en').slice(0, replay), saved!.startFen);
  const pieces = capturedBy(view)[color];
  const lead = materialLead(view.position, color);
  const thinking = search !== null && isRival(color);
  element.innerHTML = `${squareHtml('k', color)}<b>${escape(saved!.names[color])}</b><small>${thinking ? 'Pensando…' : `Con ${SIDES[color]}`}</small>`
    + `<span class="captured" role="img" aria-label="${pieces.length ? `Ha capturado: ${pieces.map((type) => PIECE_NAMES[type]).join(', ')}` : 'Sin capturas'}">`
    + `${pieces.map((type) => figureHtml(type, opposite(color))).join('')}</span>${lead > 0 ? `<span class="lead">+${lead}</span>` : ''}`;
  element.classList.toggle('active', !over() && replay === null && game.position.turn === color);
}

function refresh(): void {
  if (!saved) return;
  const near = seat();
  plate('far', opposite(near));
  plate('near', near);
  const at = replay ?? game.moves.length;
  find('moves').innerHTML = game.notation('es').map((text, index) =>
    `${index % 2 === 0 ? `<span>${index / 2 + 1}.</span>` : ''}<button type="button" data-at="${index + 1}" ${replay === null ? 'disabled' : ''} ${index + 1 === at ? 'aria-current="true"' : ''}>${text}</button>`).join('');
  const { status } = game;
  find('status').textContent = saved.result ? (({ title, detail }) => `${title} ${detail}`)(describeResult(saved.result, saved.names))
    : `${status.kind === 'playing' && status.check ? 'Jaque. ' : ''}Juegan ${SIDES[game.position.turn]}`;
  document.body.dataset.mode = replay !== null ? 'replay' : saved.mode;
  find<HTMLButtonElement>('undo').disabled = replay !== null || undoCount(saved, game) === 0;
  find<HTMLButtonElement>('hint').disabled = !canPlay() || search !== null;
  label('hint', clue ? 'Ver la jugada' : 'Pista');
  for (const id of ['first', 'previous']) find<HTMLButtonElement>(id).disabled = at === 0;
  for (const id of ['next', 'last']) find<HTMLButtonElement>(id).disabled = at === game.moves.length;
  const running = document.body.classList.contains('playing');
  label('autoplay', running ? 'Parar' : 'Reproducir');
  find('autoplay').querySelector('use')!.setAttribute('href', running ? '#i-stop' : '#i-play');
  // Al final: en el móvil, el hueco de la lista depende de lo que ocupe el estado.
  find('moves').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

let captions = 0;
async function caption(text: string): Promise<void> {
  const mine = ++captions;
  const element = find('caption');
  element.textContent = text;
  element.classList.remove('on');
  void element.offsetWidth;
  element.classList.add('on');
  await wait(1900);
  if (mine === captions) element.classList.remove('on');
}

let notices = 0;
function say(text: string): void {
  const mine = ++notices;
  find('notice').textContent = text;
  setTimeout(() => { if (mine === notices) find('notice').textContent = ''; }, 5000);
}

/** Pregunta con botones. Cerrar con Escape equivale a no contestar. */
function ask(html: string, answers: Readonly<Record<string, string>>, kind = ''): Promise<string> {
  const dialog = find<HTMLDialogElement>('ask');
  if (dialog.open) dialog.close();
  dialog.className = kind;
  dialog.innerHTML = `<form method="dialog">${html}<div class="answers">${Object.entries(answers).map(([value, text]) => `<button value="${value}">${text}</button>`).join('')}</div></form>`;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((done) => dialog.addEventListener('close', () => done(dialog.returnValue), { once: true }));
}

async function choose(moves: readonly Move[], dropped: boolean): Promise<void> {
  let [move] = moves;
  if (moves.length > 1) {
    const color = game.position.turn;
    const mine = turn;
    const answer = await ask('<h2>¿Qué figura pones?</h2>', Object.fromEntries((['q', 'r', 'b', 'n'] as const).map((type) =>
      [type, `${figureHtml(type, color)}<span>${capital(PIECE_NAMES[type])}</span>`])), 'promotion');
    if (mine !== turn) return;
    move = moves.find(({ promotion }) => promotion === answer);
  }
  if (move) await play(move, dropped);
}

function announce(square: Square): void {
  const piece = game.position.board[square];
  find('cursor').textContent = `${squareName(square)}, ${piece ? pieceName(piece) : 'vacía'}`;
}

// Pantallas

type Screen = 'menu' | 'duo' | 'rival' | 'games' | 'settings' | 'play';
let screen: Screen = 'menu';
let tab: Tab = 'escenarios';

function show(next: Screen): void {
  screen = next;
  document.body.dataset.screen = next;
  if (next !== 'play') stop();
  find('drawer').hidden = next === 'play' || next === 'menu';
  if (next === 'menu' || next === 'play') find('drawer').replaceChildren();
}

function drawer(title: string, body: string): void {
  find('drawer').innerHTML = `<header><h2 tabindex="-1">${title}</h2><button type="button" data-go="back">${iconHtml('back')}<span>Volver</span></button></header>${body}`;
  find('drawer').querySelector('h2')!.focus({ preventScroll: true });
}

function home(): void {
  leave();
  saved = null;
  stage.active = false;
  show('menu');
  void offerResume();
  showArena(settings.arena);
  gather();
}

async function offerResume(): Promise<void> {
  const resume = find('resume');
  resume.hidden = true;
  try {
    const [latest] = await listGames();
    if (!latest || latest.result || latest.moves.length === 0) return;
    resume.hidden = false;
    resume.dataset.id = latest.id;
    resume.querySelector('small')!.textContent = `${latest.names.w} contra ${latest.names.b}, ${plural(Math.ceil(latest.moves.length / 2), 'jugada', 'jugadas')}`;
  } catch { /* Sin partidas guardadas no hay nada que ofrecer. */ }
}

/** Muestra de lo que se personaliza: se juega sola la apertura del escenario. */
async function attract(from = new Game(), text?: string, circling = true): Promise<void> {
  const mine = ++turn;
  const { opening } = SCENES[settings.arena];
  showArena(settings.arena);
  const demo = from;
  stage.set(demo.position, null, false, circling);
  if (circling) stage.wander();
  else void stage.sit('w');
  await wait(circling ? 2600 : 700);
  for (const san of (text ?? (opening ? `${opening.line} ${opening.rest}` : 'Nf3 d5 g3 c5 Bg2 Nc6 O-O e5')).split(' ')) {
    if (mine !== turn) return;
    const move = parseSan(demo.position, san);
    demo.play(move);
    await stage.play(move, { playable: false, plain: circling });
    if (mine !== turn) return;
    if (circling) stage.orbit = true;
    else if (demo.status.kind === 'checkmate') return stage.finish(demo.position.turn);
    else await stage.sit('w');
    await wait(circling ? 900 : 250);
  }
}
const DEMOS: Partial<Record<keyof Settings, () => void>> = {
  arena: () => void attract(),
  mate: () => void attract(Game.replay('e4 e5 Bc4 Nc6 Qh5 Nf6'.split(' ')), 'Qxf7#', false),
};
for (const part of ['move', 'capture', 'camera'] as const) {
  DEMOS[part] = () => void attract(new Game('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5'), 'Bxf7+ Kxf7 Nxe5+ Nxe5 d4 Nxe4 Nxe4 Bxd4 Qxd4', false);
}

// Menús sobre el tablero: cada opción es una figura y su rótulo la sigue.

const upright = (): boolean => innerWidth < innerHeight;

/** Reparto de las pantallas que se eligen en el tablero; de pie, en el móvil, el menú va en columna. */
function gather(drop = true): void {
  if (screen === 'menu') {
    const tall = upright();
    const spots = tall ? [[-2.5, -3.5], [-1.5, -3.5], [-1.5, -1.5], [-1.5, 0.5], [-1.5, 2.5]] : [[-3.5, 0.5], [-2.5, -0.5], [-0.5, 0.5], [1.5, 0.5], [3.5, 0.5]];
    const cast = [['k', 'w'], ['k', 'b'], ['n', 'w'], ['r', 'b'], ['b', 'w']] as const;
    stage.gather(cast.map(([kind, color], i) => ({ kind, color, x: spots[i]![0]!, z: spots[i]![1]! })),
      tall ? { pitch: 0.72, width: 4.7, height: 8.6, x: -0.7, z: -0.6 } : { pitch: 0.5, width: 9.8, height: 5.2, x: 0, z: 0.1 }, drop);
  } else if (screen === 'duo') {
    stage.gather([{ kind: 'k', color: 'w', x: -1.5, z: 0.5 }, { kind: 'k', color: 'b', x: 0.5, z: 0.5 }],
      { pitch: 0.46, width: 4.3, height: 4.4, x: -0.5, z: upright() ? 1.5 : 0.9 }, drop);
  } else if (screen === 'rival') {
    const form = find('drawer').querySelector('form')!;
    const data = new FormData(form);
    const color: Color = data.get('color') === 'b' ? 'w' : 'b';
    stage.gather(levels.map((level, i) => ({ kind: LEVEL_PIECES[level], color, x: i - 2.5, z: i % 2 ? -0.5 : 0.5 })),
      { pitch: 0.5, width: 5.7, height: 5, x: -0.5, z: 1 }, drop);
    stage.choose(Number(data.get('level')) - 1);
  }
}

function follow(spots: readonly Spot[]): void {
  for (const element of document.querySelectorAll<HTMLElement>(`${screen === 'menu' ? '#menu' : '#drawer'} [data-cast]`)) {
    const group = element.dataset.cast!.split(' ').map((i) => spots[Number(i)]!);
    const x = group.reduce((sum, spot) => sum + spot.x, 0) / group.length;
    const [first, last] = [group[0]!, group.at(-1)!];
    element.style.cssText = `--x:${x.toFixed(1)}px;--y:${first.y.toFixed(1)}px;--cell:${first.cell.toFixed(1)}px;--right:${(last.x + last.cell / 2).toFixed(1)}px;--group:${group.length}`;
  }
}

function setupDuo(): void {
  show('duo');
  const card = (cast: number, name: string, title: string, value: string): string =>
    `<label class="stand" data-cast="${cast}"><small>${title}</small><input name="${name}" maxlength="20" autocomplete="off" placeholder="Nombre" value="${escape(value)}" /></label>`;
  drawer('Dos jugadores', `<form data-start="duo">${card(0, 'white', 'Con blancas', settings.white)}${card(1, 'black', 'Con negras', settings.black)}
    <div class="sheet"><p>Os turnáis en este dispositivo. La cámara cruza el tablero en cada jugada; toca la pantalla para saltártelo.</p>
    <button type="button" data-go="swap">${iconHtml('swap')}<span>Cambiar los colores</span></button>
    <button class="primary">Empezar</button></div></form>`);
  gather();
}

const levels = [1, 2, 3, 4, 5] as const satisfies readonly Level[];

function setupRival(): void {
  show('rival');
  const colors = [['w', 'Blancas', squareHtml('k', 'w')], ['b', 'Negras', squareHtml('k', 'b')], ['random', 'Al azar', `<span class="square both">${figureHtml('k', 'w')}${figureHtml('k', 'b')}</span>`]] as const;
  drawer('Elige rival', `<form data-start="rival">
    <fieldset class="line"><legend class="unseen">Nivel</legend>${levels.map((level, i) =>
      `<label class="stand" data-cast="${i}"><input type="radio" name="level" value="${level}" ${level === settings.level ? 'checked' : ''} /><b>${LEVELS[level].name}</b></label>`).join('')}</fieldset>
    <div class="sheet"><p id="foe" aria-live="polite"></p>
    <fieldset class="colors"><legend>Juegas con</legend>${colors.map(([value, name, picture], i) =>
      `<label class="choice"><input type="radio" name="color" value="${value}" ${i === 0 ? 'checked' : ''} />${picture}<b>${name}</b></label>`).join('')}</fieldset>
    <button class="primary">Empezar</button></div></form>`);
  describeFoe();
  gather();
}

function describeFoe(): void {
  const level = Number(find('drawer').querySelector<HTMLInputElement>('[name="level"]:checked')!.value) as Level;
  find('foe').innerHTML = `<b>${LEVELS[level].name}</b><small>${LEVELS[level].description}</small>`;
}

/** Con qué color se lee el resultado: entre dos no gana ni pierde «quien juega». */
function outcome({ result, mode, color }: SavedGame): string {
  if (!result) return 'pending';
  if (mode === 'duo' || !result.winner) return '';
  return result.winner === color ? 'won' : 'lost';
}

/** Las tres primeras jugadas, que es como se reconoce una partida en una planilla. */
function opening({ moves, startFen }: SavedGame): string {
  try {
    return Game.replay(moves.slice(0, 6), startFen).notation('es').map((text, i) => (i % 2 ? text : `${i / 2 + 1}. ${text}`)).join(' ') + (moves.length > 6 ? '…' : '');
  } catch {
    return '';
  }
}

async function showGames(): Promise<void> {
  show('games');
  drawer('Mis partidas', '<p>Buscando partidas…</p>');
  let games: SavedGame[];
  try {
    games = await listGames();
  } catch {
    if (screen === 'games') drawer('Mis partidas', '<p>Este navegador no deja guardar partidas. En una ventana privada es normal.</p>');
    return;
  }
  if (screen !== 'games') return;
  const date = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  drawer('Mis partidas', games.length === 0 ? '<p>Todavía no hay ninguna. Se guardan solas en cuanto empiezas a jugar.</p>'
    : `<ul class="games">${games.map((one) => `<li><button type="button" class="open" data-open="${one.id}">
        <span class="score ${outcome(one)}">${one.result ? (one.result.winner ? { w: '1-0', b: '0-1' }[one.result.winner] : '½-½') : 'Seguir'}</span>
        <span class="names"><small>Blancas</small><b>${escape(one.names.w)}</b><small>Negras</small><b>${escape(one.names.b)}</b></span>
        <span class="line">${opening(one)}</span>
        <small>${one.result ? `${capital(describeResult(one.result, one.names).detail)}. ` : ''}${date.format(one.created)}, ${plural(Math.ceil(one.moves.length / 2), 'jugada', 'jugadas')}${one.level ? `, nivel ${LEVELS[one.level].name}` : ''}</small></button>
        <button type="button" data-delete="${one.id}" aria-label="Borrar la partida de ${escape(one.names.w)} contra ${escape(one.names.b)}">${iconHtml('trash')}</button></li>`).join('')}</ul>`);
}

function showSettings(): void {
  if (screen !== 'settings') {
    show('settings');
    if (!saved) void attract();
  }
  drawer('Personalización', '<div class="tabs" role="tablist"></div><div class="options" role="tabpanel"></div>');
  renderOptions();
}

function renderOptions(): void {
  const box = find('drawer');
  box.querySelector('.tabs')!.innerHTML = (Object.keys(TABS) as Tab[]).map((key) => `<button type="button" role="tab" data-tab="${key}" aria-selected="${key === tab}">${TABS[key]}</button>`).join('');
  box.querySelector('.options')!.innerHTML = PANELS[tab]();
}

/** Desde una partida se vuelve a ella; desde cualquier otro sitio, al menú. */
function back(): void {
  if (saved) {
    show('play');
    refresh();
    return;
  }
  home();
}

async function openSaved(id: string): Promise<void> {
  const found = (await listGames()).find((one) => one.id === id);
  if (!found) return;
  try {
    enter(found, false);
  } catch {
    say('Esa partida está dañada y no se puede abrir');
  }
}

function listen(): void {
  const actions: Record<string, () => void> = {
    duo: setupDuo, rival: setupRival, games: () => void showGames(), settings: showSettings, back,
    resume: () => void openSaved(find('resume').dataset.id!),
    menu: home,
    undo, hint: () => void help(), resign: () => void giveUp('resign'), draw: () => void giveUp('draw'),
    top: () => {
      const top = document.body.classList.toggle('top');
      stage.view(top);
      label('top', top ? 'En perspectiva' : 'Desde arriba');
    },
    first: () => { stop(); void seek(0); }, previous: () => { stop(); void seek(replay! - 1); },
    next: () => { stop(); void seek(replay! + 1); }, last: () => { stop(); void seek(game.moves.length); },
    autoplay: () => {
      if (document.body.classList.toggle('playing')) void autoplay();
      else stop();
    },
    branch,
    swap: () => {
      const [white, black] = ['white', 'black'].map((name) => find('drawer').querySelector<HTMLInputElement>(`[name="${name}"]`)!);
      [white!.value, black!.value] = [black!.value, white!.value];
    },
  };
  document.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-go],[data-at],[data-open],[data-delete],[data-tab],[data-set]');
    if (!target) return;
    const { go, at, open, delete: gone, tab: nextTab, set } = target.dataset;
    if (go) actions[go]?.();
    else if (at) { stop(); void seek(Number(at)); }
    else if (open) void openSaved(open);
    else if (gone) void ask('<h2>¿Borrar esta partida?</h2><p>No se puede recuperar.</p>', { yes: 'Borrar', no: 'Conservar' }).then(async (answer) => {
      if (answer !== 'yes') return;
      await deleteGame(gone);
      await showGames();
    });
    else if (nextTab) {
      tab = nextTab as Tab;
      renderOptions();
      find('drawer').querySelector<HTMLElement>(`[data-tab="${tab}"]`)!.focus();
    } else if (set) {
      const [part, value] = set.split(':') as [keyof Settings, string];
      remember({ [part]: value });
      renderOptions();
      find('drawer').querySelector<HTMLElement>(`[data-set="${set}"]`)!.focus({ preventScroll: true });
      if (saved) showArena(part === 'arena' ? settings.arena : shown!);
      else if (DEMOS[part]) DEMOS[part]();
      else dress(shown!);
      if (saved && part === 'camera') void stage.sit(seat());
    }
  });
  document.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.matches('[data-follow]')) remember({ follow: target.checked });
    else if (target.name === 'level') {
      stage.choose(Number(target.value) - 1);
      describeFoe();
    } else if (target.name === 'color') gather(false);
  });
  // En el menú, la figura de la opción que se señala da un salto.
  for (const event of ['pointerover', 'focusin'] as const) document.addEventListener(event, ({ target }) => {
    const card = screen === 'menu' ? (target as HTMLElement).closest?.<HTMLElement>('.stand') : null;
    if (card) stage.choose(Number(card.dataset.cast!.split(' ')[0]));
  });
  addEventListener('resize', () => { if (screen === 'menu' || screen === 'duo' || screen === 'rival') gather(false); });
  document.addEventListener('submit', (event) => {
    const form = event.target as HTMLFormElement;
    const kind = form.dataset.start;
    if (!kind) return;
    event.preventDefault();
    const data = new FormData(form);
    if (kind === 'duo') {
      const [white, black] = ['white', 'black'].map((name) => String(data.get(name)).trim()) as [string, string];
      remember({ white, black });
      const names = { w: white || 'Blancas', b: black || 'Negras' };
      // Con el mismo nombre no se sabría quién ha ganado.
      if (names.w === names.b) names.b += ' 2';
      tally = {};
      begin({ mode: 'duo', color: 'w', level: null, names });
    } else {
      const level = Number(data.get('level'));
      if (!isLevel(level)) return;
      remember({ level });
      const pick = data.get('color');
      const color: Color = pick === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : pick === 'b' ? 'b' : 'w';
      begin({ mode: 'rival', color, level, names: { [color]: 'Tú', [opposite(color)]: 'Stockfish' } as Record<Color, string> });
    }
  });
  document.addEventListener('keydown', (event) => {
    if (find<HTMLDialogElement>('ask').open) return;
    if (event.key === 'Escape' && !find('drawer').hidden) back();
    else if (replay !== null && screen === 'play' && document.activeElement !== find('board')) {
      const step = { ArrowLeft: replay - 1, ArrowRight: replay + 1, Home: 0, End: game.moves.length }[event.key];
      if (step === undefined) return;
      event.preventDefault();
      stop();
      void seek(step);
    }
  });
}

try {
  const response = await fetch(`${BASE}figures.bin`);
  if (!response.ok) throw new Error('no se han podido cargar las figuras');
  stage = new Stage(new Renderer(find<HTMLCanvasElement>('board'), await response.arrayBuffer()), (moves, dropped) => void choose(moves, dropped), announce);
  stage.onCast = follow;
  listen();
  home();
  find('loading').remove();
  if (import.meta.env.PROD) void navigator.serviceWorker?.register(`${BASE}sw.js`);
} catch (error) {
  find('loading').textContent = `No se puede abrir Jaque: ${error instanceof Error ? error.message : 'error desconocido'}.`;
}
