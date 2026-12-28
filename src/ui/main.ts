/// <reference types="vite/client" />
import { LEVELS, hint, isLevel, rivalMove } from '../engine/rival.ts';
import type { Level } from '../engine/rival.ts';
import { Stockfish } from '../engine/stockfish.ts';
import { addMark, createGame, describeResult, openGame, resign, undoCount, updateGame } from '../games/record.ts';
import type { NewGame, Result, SavedGame } from '../games/record.ts';
import { progressOf } from '../games/progress.ts';
import { deleteGame, listGames, saveGame } from '../games/store.ts';
import { addLines, answerLine, dayOf, dueLines, lineKey, loadStudy, mergeStudy, passEnding, removeLine, saveStudy } from '../games/study.ts';
import type { Study } from '../games/study.ts';
import { allToPgn, merge, readBackup, toBackup, toPgn } from '../games/transfer.ts';
import { Game, formatFen, opposite, parseSan, parseUci, squareName, toUci } from '../rules/index.ts';
import type { Color, Move, PieceType, Square } from '../rules/index.ts';
import type { Catalog } from '../openings/catalog.ts';
import { ENDINGS } from '../endings/endings.ts';
import { drillsOf } from '../review/drills.ts';
import { Reviewer, worstMoves } from '../review/review.ts';
import type { Mark, Verdict } from '../review/review.ts';
import type { ArenaName } from '../scene/arenas.ts';
import { flatSymbols } from '../scene/flat.ts';
import { Renderer } from '../scene/renderer.ts';
import { Stage, calm } from '../scene/stage.ts';
import { EndingLesson } from './ending.ts';
import { bookHtml, browse, frameHtml, lineName, view, viewed } from './explorer.ts';
import { DrillLesson } from './lessons.ts';
import type { Lesson, Table } from './lessons.ts';
import { capturedBy, materialLead } from './material.ts';
import { SCENES, openingScene } from './openings.ts';
import { PIECE_NAMES, diagramHtml, figureHtml, iconHtml, pieceName, squareHtml } from './pieces.ts';
import { OPTIONS, bannerHtml, coverHtml, shelfHtml } from './portada.ts';
import type { Option } from './portada.ts';
import { PracticeLesson } from './practice.ts';
import { progressHtml } from './progress.ts';
import { PANELS, TABS, remember, settings } from './settings.ts';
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
/** La valoración en marcha. Va aparte porque la respuesta del rival no la cancela. */
let judging: AbortController | null = null;
let since = 0;
/** Lo que se practica en el tablero, si no es una partida. */
let lesson: Lesson | null = null;
let clue: Move | null = null;
/** Victorias seguidas de esta sesión entre las mismas dos personas. */
let tally: Record<string, number> = {};

const over = (): boolean => saved?.result != null;
const isRival = (color: Color): boolean => saved?.mode === 'rival' && color !== saved.color;
const seat = (): Color => (saved?.mode === 'duo' && settings.camera !== 'fija' && replay === null && !over() ? game.position.turn : saved?.color ?? 'w');

function showArena(name: ArenaName): void {
  dress(name);
  if (name === shown) return;
  stage.renderer.setArena(name, shown !== null && !stage.resting && !calm());
  shown = name;
}

function dress(name: ArenaName): void {
  const { renderer } = stage;
  renderer.tiles = settings.tiles === 'propia' ? SCENES[name].tiles : settings.tiles;
  renderer.figures = settings.figures === 'propia' ? SCENES[name].figures : settings.figures;
  if (renderer.hour !== settings.hour) renderer.refreshShadows();
  renderer.hour = settings.hour;
  Object.assign(stage, { move: settings.move, capture: settings.capture, mate: settings.mate, camera: settings.camera });
}

const arenaOf = (current: Game): ArenaName => (settings.follow ? openingScene(current) : undefined) ?? settings.arena;

async function store(): Promise<void> {
  if (!saved || lesson) return;
  try {
    await saveGame(saved);
  } catch {
    say('No se ha podido guardar la partida en este navegador');
  }
}

function leave(): void {
  moveOn();
  judging?.abort();
  judging = null;
  lesson = null;
}

/** Deja de esperar lo que dependía de la posición anterior. */
function moveOn(): void {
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
  // Antes de enseñar el tablero: desde el menú no hay nada que fundir.
  showArena(arenaOf(game));
  show('play');
  stage.set(game.position, game.moves.at(-1) ?? null, canPlay(), entrance);
  void stage.arrive(seat());
  refresh();
  if (entrance) void caption(next.mode === 'duo' ? `${next.names.w} contra ${next.names.b}` : `Nivel ${LEVELS[next.level!].name}`);
  void think();
  void review();
}

function begin(options: NewGame): void {
  enter(createGame(options), true);
  void store();
  void navigator.storage?.persist?.();
}

const canPlay = (): boolean => (lesson ? lesson.ready : true) && replay === null && !over() && !isRival(game.position.turn);

async function play(move: Move, dropped = false): Promise<void> {
  if (!saved || over()) return;
  if (lesson) return practise(move, dropped);
  moveOn();
  const mine = turn;
  const mover = game.position.turn;
  game.play(move);
  const now = performance.now();
  saved = updateGame(saved, game, now - since);
  since = now;
  void store();
  refresh();
  // Antes que la respuesta del rival: el motor atiende las peticiones en orden.
  if (saved.rated && !isRival(mover)) void rate(game.moves.length - 1);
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
    begin({ mode: saved.mode, level: saved.level, rated: saved.rated, color: opposite(saved.color), names: { w: saved.names.b, b: saved.names.w } });
  } else if (answer === 'menu') home();
  else {
    replay = game.moves.length;
    stage.set(game.position, game.moves.at(-1) ?? null, false);
    void stage.sit(seat());
    refresh();
    void review();
  }
}

/** Si le toca a la máquina, busca su respuesta y la juega. */
async function think(): Promise<void> {
  if (!saved || lesson || over() || replay !== null || !isRival(game.position.turn)) return;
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
  if (!saved || lesson || replay !== null) return;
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

// Valoración

const VERDICTS: Readonly<Record<Verdict, readonly [name: string, sign: string]>> = {
  excellent: ['Excelente', '★'], good: ['Buena', '✓'], inaccuracy: ['Imprecisión', '?!'],
  mistake: ['Error', '?'], blunder: ['Error grave', '??'], doubtful: ['Dudosa', '·'],
};
const signHtml = ({ verdict }: Mark): string => `<i class="mark ${verdict}" title="${VERDICTS[verdict][0]}">${VERDICTS[verdict][1]}</i>`;

/** Valora la jugada recién hecha. */
async function rate(ply: number): Promise<void> {
  if (!saved) return;
  const current = new AbortController();
  judging = current;
  drawNote();
  try {
    const mark = await new Reviewer(engine, game, saved.startFen, current.signal).judge(ply);
    if (current.signal.aborted) return;
    saved = addMark(saved, ply, mark);
    void store();
  } catch {
    if (current.signal.aborted) return;
    say('No se ha podido valorar la jugada');
  }
  judging = null;
  refresh();
}

/** Valora, una a una, las jugadas de una partida terminada que aún no lo están. */
async function review(): Promise<void> {
  if (!saved || replay === null) return;
  judging?.abort();
  const current = new AbortController();
  judging = current;
  const reviewer = new Reviewer(engine, game, saved.startFen, current.signal);
  // Sin catálogo se repasa igual: solo falta el nombre de la apertura.
  void loadCatalog().then(() => { if (replay !== null) drawNote(); }, () => {});
  try {
    for (let ply = 0; ply < game.moves.length; ply++) {
      if (saved.marks?.[ply]) continue;
      drawNote();
      const mark = await reviewer.judge(ply);
      if (current.signal.aborted) return;
      saved = addMark(saved, ply, mark);
      void store();
      // Solo se añade lo nuevo: rehacer la lista cada medio segundo se comería los toques.
      find('moves').querySelector(`[data-at="${ply + 1}"]`)?.insertAdjacentHTML('beforeend', signHtml(mark));
    }
  } catch {
    if (current.signal.aborted) return;
    say('No se ha podido valorar la partida');
  }
  judging = null;
  drawNote();
}

/** La valoración de la jugada que se ve y, al repasar, la gráfica y los errores que más costaron. */
function drawNote(): void {
  if (!saved) return;
  if (lesson) {
    find('note').hidden = false;
    find('chart').hidden = true;
    document.body.classList.add('noted');
    write(`${lesson.html}<div>${Object.entries(lesson.buttons).map(([name, text]) => `<button type="button" data-act="${name}">${text}</button>`).join('')}</div>`);
    return;
  }
  const { marks = [], rated, color, mode } = saved;
  const reviewing = replay !== null;
  const turnOf = (ply: number): Color => game.positions[ply]!.turn;
  const ply = reviewing ? replay! - 1 : game.moves.findLastIndex((_, i) => !isRival(turnOf(i)));
  const mark = marks[ply];
  const box = find('note');
  box.hidden = !(reviewing ? game.moves.length > 0 : rated);
  document.body.classList.toggle('noted', !box.hidden);
  if (box.hidden) return;

  const parts: string[] = [];
  if (mark) {
    parts.push(`<h3 class="${mark.verdict}">${signHtml(mark)}<span>${VERDICTS[mark.verdict][0]}</span><small>${nameOf(game, ply)}</small></h3><p>${escape(mark.comment)}</p>`);
  } else if (ply < 0) parts.push(`<p>${reviewing ? 'Avanza para ver la valoración de cada jugada.' : 'Aquí saldrá la valoración de cada jugada tuya.'}</p>`);
  else parts.push(`<p>${judging ? 'Valorando la jugada…' : 'Esta jugada está sin valorar.'}</p>`);

  if (reviewing && catalog) {
    if (replay === 0) parts.push(`<p class="book">${describeOpening(game)}</p>`);
    else {
      const { openings, plies } = catalog.recognise(game.positions.slice(0, replay! + 1));
      const name = openings.at(-1)?.name;
      if (name && plies >= replay! - 1) parts.push(`<p class="book">${plies === replay ? name : `Aquí se sale del catálogo: ${name}`}</p>`);
    }
  }

  const buttons: string[] = [];
  if (!reviewing) buttons.push('<button type="button" data-go="unrate">Dejar de valorar</button>');
  else {
    const failed = mark && (mark.verdict === 'inaccuracy' || mark.verdict === 'mistake' || mark.verdict === 'blunder');
    if (failed && mode === 'rival' && turnOf(ply) === color) buttons.push('<button type="button" data-go="retry">Reintentar</button>');
    if (!judging) {
      const worst = worstMoves(marks, turnOf, mode === 'duo' ? null : color);
      if (worst.length > 0) parts.push(`<p class="worst"><span>Lo que más costó:</span> ${worst.map((at) => `<button type="button" data-at="${at + 1}" ${at === ply ? 'aria-current="true"' : ''}>${nameOf(game, at)}</button>`).join('')}</p>`);
      else if (marks.length > 0 && marks.every(Boolean)) parts.push('<p class="worst">Sin errores que destacar.</p>');
    }
  }
  if (buttons.length > 0) parts.push(`<div>${buttons.join('')}</div>`);
  write(parts.join(''));

  const chart = find('chart');
  chart.hidden = !reviewing;
  if (!reviewing) return;
  const count = game.moves.length;
  const done = marks.filter(Boolean).length;
  const known = marks.flatMap((one, i) => (one ? [{ x: (i + 1) / count * 100, ...one }] : []));
  const area = known.length ? `<path d="M0 100V50${known.map(({ x, chance }) => `L${x} ${100 - chance}`).join('')}V100Z" />` : '';
  const faults = known.filter(({ verdict: kind }) => kind === 'mistake' || kind === 'blunder').map(({ x, verdict: kind }) => `<line class="${kind}" x1="${x}" x2="${x}" y1="0" y2="100" />`).join('');
  const here = replay! / count * 100;
  chart.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${area}<line class="half" x1="0" x2="100" y1="50" y2="50" />${faults}<line class="here" x1="${here}" x2="${here}" y1="0" y2="100" /></svg>${judging ? `<small>Valorando ${done + 1} de ${count}</small>` : ''}`;
  chart.ariaLabel = mark ? `Las blancas tienen un ${mark.chance} % de probabilidad de ganar` : 'Gráfica de la partida';
}

/** «4. Cxe5» o «4… Dg5». */
function nameOf(one: Game, ply: number): string {
  const { turn: mover, fullmoveNumber } = one.positions[ply]!;
  return `${fullmoveNumber}${mover === 'w' ? '.' : '…'} ${one.notation('es')[ply]}`;
}

/** Escribe la nota solo si cambia: rehacerla sin motivo se comería los toques en sus botones. */
function write(html: string): void {
  const verdict = find('verdict');
  if (verdict.dataset.html === html) return;
  verdict.dataset.html = html;
  verdict.innerHTML = html;
}

/** Vuelve a la posición de la jugada fallada para jugar otra, con valoración. */
function retry(): void {
  if (!saved || !replay) return;
  const { mode, color, level, names } = saved;
  begin({ mode, color, level, names, rated: true, startFen: formatFen(game.positions[replay - 1]!) });
}

function unrate(): void {
  if (!saved) return;
  judging?.abort();
  judging = null;
  saved = { ...saved, rated: false };
  remember({ rated: false });
  void store();
  refresh();
}

// Lecciones

/** Pone una lección en el tablero. La partida que la sostiene no se guarda. */
async function teach(next: Lesson): Promise<void> {
  leave();
  saved = createGame({ mode: 'rival', color: next.color, level: null, startFen: next.startFen, names: { [next.color]: 'Tú', [opposite(next.color)]: 'Rival' } as Record<Color, string> });
  game = new Game(next.startFen);
  replay = null;
  lesson = next;
  const current = new AbortController();
  judging = current;
  const table: Table = {
    engine, game, startFen: next.startFen, signal: current.signal,
    play: (move) => animate(move),
    back: (count) => {
      for (let i = 0; i < count; i++) game.undo();
    },
    draw: () => { if (!current.signal.aborted) settle(); },
  };
  stage.active = true;
  showArena(arenaOf(game));
  show('play');
  stage.set(game.position, null, canPlay());
  // Sin recorrido: la lección mueve enseguida, y mover corta el viaje de la cámara.
  stage.face(next.color);
  refresh();
  await next.start(table);
  if (!current.signal.aborted) settle();
}

/** Deja el tablero como dice la lección. */
function settle(): void {
  stage.go(game.position, game.moves.at(-1) ?? null, canPlay());
  stage.hint(...lesson!.arrow);
  refresh();
}

async function animate(move: Move, dropped = false): Promise<void> {
  game.play(move);
  refresh();
  await stage.play(move, { playable: false, dropped, plain: true });
}

async function practise(move: Move, dropped: boolean): Promise<void> {
  const current = lesson;
  await animate(move, dropped);
  if (current !== lesson) return;
  try {
    await current!.moved(move);
  } catch {
    if (current === lesson) say('Stockfish no responde');
  }
}

/** Empieza por el primer ejercicio pendiente. `after` es el que se acaba de dejar, para no repetirlo seguido. */
async function drill(after?: string): Promise<void> {
  const from = screen;
  let games: SavedGame[] = [];
  try {
    games = await listGames();
  } catch { /* Sin partidas guardadas no hay ejercicios. */ }
  if (screen !== from) return;
  const all = drillsOf(games);
  const pending = all.filter(({ solved }) => !solved);
  if (pending.length === 0) {
    if (from === 'play') home();
    const answer = await ask(all.length > 0 ? `<h2>Todos resueltos</h2><p>Saldrán más cuando repases otra partida. Llevas ${plural(all.length, 'ejercicio', 'ejercicios')}.</p>`
      : '<h2>Aún no hay ejercicios</h2><p>Salen de tus fallos contra la máquina. Abre una partida terminada, espera a que se valore y vuelve.</p>',
    all.length > 0 ? { again: 'Repetirlos', close: 'Cerrar' } : { games: 'Mis partidas', close: 'Cerrar' });
    if (answer === 'games') void showGames();
    if (answer === 'again') {
      await Promise.all(games.filter(({ solved }) => solved?.length).map((one) => saveGame({ ...one, solved: [] })));
      void drill();
    }
    return;
  }
  const keyOf = (one: { id: string; ply: number }): string => `${one.id} ${one.ply}`;
  const next = pending[(pending.findIndex((one) => keyOf(one) === after) + 1) % pending.length]!;
  const source = games.find(({ id }) => id === next.id)!;
  void teach(new DrillLesson(next, {
    failed: nameOf(openGame(source), next.ply),
    left: pending.length,
    sayMark: (mark) => `${mark.verdict === 'excellent' || mark.verdict === 'good' ? '' : `<h3 class="${mark.verdict}">${signHtml(mark)}<span>${VERDICTS[mark.verdict][0]}</span></h3>`}<p>${mark.comment}</p>`,
    onSolved: () => void saveGame({ ...source, solved: [...source.solved ?? [], next.ply] }).catch(() => say('No se ha podido guardar el progreso')),
    onNext: () => void drill(keyOf(next)),
  }));
}

// Aperturas

/** El catálogo pesa y casi nunca hace falta al empezar: se carga la primera vez que se usa. */
let catalog: Catalog | null = null;
async function loadCatalog(): Promise<Catalog> {
  if (!catalog) {
    const [{ Catalog: Book }, { default: lines }] = await Promise.all([import('../openings/catalog.ts'), import('../openings/lines.ts')]);
    catalog ??= new Book(lines);
  }
  return catalog;
}

async function showOpenings(): Promise<void> {
  leave();
  saved = null;
  stage.active = false;
  show('openings');
  paintOpening();
  drawer('<p>Abriendo el catálogo…</p>');
  try {
    await loadCatalog();
  } catch {
    if (screen === 'openings') drawer('<p>No se ha podido abrir el catálogo. Comprueba la conexión y vuelve a entrar.</p>');
    return;
  }
  if (screen !== 'openings') return;
  drawer(frameHtml());
  renderBook();
}

function renderBook(): void {
  find('book').innerHTML = bookHtml(catalog!, study);
  paintOpening();
}
const paintOpening = (): void => paint(viewed(), view.sheet?.color ?? 'w', 'Apertura');

/** Después de pulsar un botón del catálogo. */
function explore(): void {
  find<HTMLInputElement>('search').value = view.query;
  renderBook();
  if (view.query) return;
  find('drawer').scrollTop = 0;
  // El botón pulsado ya no existe: el foco pasa a la jugada en la que se está o al título.
  const heading = find('drawer').querySelector<HTMLElement>('h2');
  (find('book').querySelector<HTMLElement>('.steps [aria-current], h3[tabindex]') ?? heading)?.focus({ preventScroll: true });
}

/** Lo que se estudia fuera de las partidas. */
let study = loadStudy();
function learn(next: Study): void {
  study = next;
  try {
    saveStudy(study);
  } catch {
    say('No se ha podido guardar el progreso en este navegador');
  }
}

const sayPractice = (mark: Mark): string => `<h3 class="${mark.verdict}">${signHtml(mark)}<span>${VERDICTS[mark.verdict][0]}</span></h3><p>${mark.comment}</p>`;

/** Repasa de memoria la primera línea que toque hoy. */
async function recall(): Promise<void> {
  const book = await loadCatalog();
  const today = dayOf();
  const due = dueLines(study, today);
  const [line] = due;
  if (!line) {
    void showOpenings();
    return;
  }
  const key = lineKey(line);
  void teach(new PracticeLesson({
    catalog: book, line: line.moves, color: line.color, guided: false, sayMark: sayPractice,
    onContinue: () => {}, onLeave: () => void showOpenings(),
    review: {
      name: lineName(book, line), left: due.length,
      onDone: (right) => {
        learn(answerLine(study, key, right, today));
        const days = Math.round((Date.parse(study.lines.find((one) => lineKey(one) === key)!.due) - Date.parse(today)) / 86_400_000);
        return days === 1 ? 'Volverá mañana.' : `Volverá dentro de ${days} días.`;
      },
      onNext: () => void recall(),
    },
  }));
}

/** Añade al repaso las líneas de la ficha abierta. */
function learnSheet(): void {
  const { sheet } = view;
  if (!sheet) return;
  learn(addLines(study, sheet.lines.map(({ moves }) => ({ moves: moves.split(' '), color: sheet.color })), dayOf()));
  explore();
}

function practiseLine(color: Color): void {
  const { line } = view;
  // Con negras hace falta al menos una jugada suya: si no la hay, se sigue la línea más corta.
  const full = color === 'b' && line.length < 2 ? [...line, ...catalog!.rest(Game.replay(line).position)] : line;
  const entry = { moves: full, color };
  const known = study.lines.some((one) => lineKey(one) === lineKey(entry));
  void teach(new PracticeLesson({
    catalog: catalog!, line: full, color, guided: true,
    sayMark: sayPractice,
    ...(!known && { onSave: () => learn(addLines(study, [entry], dayOf())) }),
    onContinue: (played) => {
      const start = createGame(againstMachine(color));
      enter(updateGame(start, played), false);
      void store();
    },
    onLeave: () => void showOpenings(),
  }));
}

function againstMachine(color: Color): NewGame {
  const { level, rated } = settings;
  return { mode: 'rival', color, level: isLevel(level) ? level : 2, rated, names: { [color]: 'Tú', [opposite(color)]: 'Stockfish' } as Record<Color, string> };
}

/** Qué apertura se jugó y dónde se dejó el catálogo. */
function describeOpening(one: Game): string {
  const { openings, plies } = catalog!.recognise(one.positions);
  const name = openings.at(-1)?.name;
  if (!name) return '';
  return plies < one.moves.length ? `${name}. Fuera del catálogo en ${nameOf(one, plies)}` : name;
}

// Finales

function showEndings(): void {
  leave();
  saved = null;
  stage.active = false;
  show('endings');
  drawer(`<p>Practica contra la mejor defensa. Cada uno tiene tres posiciones.</p><div class="list endings">${ENDINGS.map(({ id, title, how, color, pieces }) =>
    `<button type="button" class="choice" data-ending="${id}"><span class="set">${squareHtml('k', color)}${pieces.map((type) => squareHtml(type, color)).join('')}</span><span><b>${title}</b><small>${how}</small>${study.endings[id] ? `<small class="won">✓ Superado en ${plural(study.endings[id], 'jugada', 'jugadas')}</small>` : ''}</span></button>`).join('')}</div>`);
  paintEnding(ENDINGS[0]!.id);
}

function paintEnding(id: string): void {
  const { starts, color, title } = ENDINGS.find((one) => one.id === id)!;
  paint(new Game(starts[0]), color, title);
}

function practiseEnding(id: string, start = 0): void {
  const ending = ENDINGS.find((one) => one.id === id)!;
  void teach(new EndingLesson(ending, start, {
    onPassed: (moves) => learn(passEnding(study, id, moves)),
    onAgain: () => practiseEnding(id, start + 1),
    onLeave: showEndings,
  }));
}

// Progreso

async function showProgress(): Promise<void> {
  show('progress');
  picture();
  drawer('<p>Haciendo cuentas…</p>');
  let games: SavedGame[] = [];
  try {
    games = await listGames();
  } catch { /* Sin partidas guardadas quedan los finales y el repaso. */ }
  if (screen !== 'progress') return;
  listed = games;
  const drills = drillsOf(games);
  drawer(progressHtml(progressOf(games), { solved: drills.filter(({ solved }) => solved).length, total: drills.length }, study));
  const latest = find('drawer').querySelectorAll<HTMLElement>('[data-column]');
  picture(games.find(({ id }) => id === latest[latest.length - 1]?.dataset.open));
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
  const { mode, color, level, names, rated } = saved;
  begin({ mode, color, level, names, rated, startFen: formatFen(position) });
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
  const { turn: opener, fullmoveNumber } = game.positions[0]!;
  // Si empezaron las negras, su primera jugada va en su columna.
  const skip = opener === 'b' ? 1 : 0;
  find('moves').innerHTML = (skip && game.moves.length > 0 ? `<span>${fullmoveNumber}.</span><span>…</span>` : '') + game.notation('es').map((text, index) =>
    `${(index + skip) % 2 === 0 ? `<span>${fullmoveNumber + (index + skip) / 2}.</span>` : ''}<button type="button" data-at="${index + 1}" ${replay === null ? 'disabled' : ''} ${index + 1 === at ? 'aria-current="true"' : ''}>${text}${saved!.marks?.[index] ? signHtml(saved!.marks[index]) : ''}</button>`).join('');
  drawNote();
  const { status } = game;
  find('status').textContent = lesson ? lesson.title : saved.result ? (({ title, detail }) => `${title} ${detail}`)(describeResult(saved.result, saved.names))
    : `${status.kind === 'playing' && status.check ? 'Jaque. ' : ''}Juegan ${SIDES[game.position.turn]}`;
  document.body.dataset.mode = lesson ? 'lesson' : replay !== null ? 'replay' : saved.mode;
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

type Screen = 'menu' | 'games' | 'openings' | 'endings' | 'progress' | 'settings' | 'play';
let screen: Screen = 'menu';
let tab: Tab = 'escenarios';

function show(next: Screen): void {
  screen = next;
  document.body.dataset.screen = next;
  if (next !== 'play') stop();
  // En estas el diagrama ocupa el sitio del tablero.
  stage.resting = next !== 'settings' && next !== 'play';
  document.body.classList.toggle('flat', stage.resting && next !== 'menu');
  delete find('diagram').dataset.id;
  find('drawer').hidden = next === 'play' || next === 'menu';
  if (next === 'menu' || next === 'play') find('drawer').replaceChildren();
}

/** La ficha del menú que lleva a cada pantalla: le da el título y la ilustración de la cabecera. */
const ENTRIES: Partial<Record<Screen, Option>> = { games: 'partidas', openings: 'aperturas', endings: 'finales', progress: 'progreso', settings: 'ajustes' };

function drawer(body: string): void {
  const entry = ENTRIES[screen]!;
  find('drawer').innerHTML = `<header>${bannerHtml(entry)}<h2 tabindex="-1">${OPTIONS[entry]}</h2><button type="button" data-go="back">${iconHtml('back')}<span>Volver</span></button></header>${body}`;
  find('drawer').querySelector('h2')!.focus({ preventScroll: true });
}

function home(): void {
  // Al dejar una partida a medias, lo natural es que espere ahí mismo.
  if (saved && !lesson && !over()) option = 'seguir';
  leave();
  saved = null;
  stage.active = false;
  show('menu');
  void openMenu();
}

/** Enseña una partida en el diagrama, vista desde quien la juega; sin partida, la posición inicial. */
function picture(one?: SavedGame): void {
  const near = one ? (one.mode === 'rival' ? one.color : 'w') : settings.mode === 'rival' && settings.side === 'b' ? 'b' : 'w';
  let current = new Game();
  try {
    if (one) current = openGame(one);
  } catch { /* Una partida dañada se queda en la posición inicial. */ }
  paint(current, near, one ? `Partida de ${one.names.w} contra ${one.names.b}` : 'Posición inicial');
}

function paint(current: Game, near: Color, title: string): void {
  const box = find('diagram');
  box.innerHTML = `<div>${diagramHtml(current.position, current.moves.at(-1), near)}</div>`;
  box.ariaLabel = title;
}

/** A quién le toca, o nada si la partida está dañada. */
function moverOf(one: SavedGame): Color | undefined {
  try {
    return openGame(one).position.turn;
  } catch {
    return undefined;
  }
}

let option: Option = 'jugar';
/** Lo que el menú cuenta de cada opción. `open` es la partida a medias, si la hay. */
let lobby: { games: readonly SavedGame[]; open: SavedGame | null; pending: number } = { games: [], open: null, pending: 0 };
let greeted = false;

/** Prepara el menú. Se queda en la opción de la que se viene; la primera vez o al dejar una partida, en la que está a medias. */
async function openMenu(): Promise<void> {
  let games: SavedGame[] = [];
  try {
    games = await listGames();
  } catch { /* Sin partidas guardadas quedan las demás opciones. */ }
  if (screen !== 'menu') return;
  const [latest] = games;
  const open = latest && !latest.result && latest.moves.length > 0 && moverOf(latest) ? latest : null;
  lobby = { games, open, pending: drillsOf(games).filter(({ solved }) => !solved).length };
  if (open && !greeted) option = 'seguir';
  if (!open && option === 'seguir') option = 'jugar';
  greeted = true;
  const position = open && ((one: Game) => diagramHtml(one.position, one.moves.at(-1), open.mode === 'rival' ? open.color : 'w'))(openGame(open));
  find('shelf').innerHTML = shelfHtml(option, position, { ejercicios: lobby.pending, aperturas: dueLines(study, dayOf()).length });
  if (open) {
    const one = openGame(open);
    showArena(arenaOf(one));
    stage.set(one.position, one.moves.at(-1) ?? null, false);
    stage.face(open.mode === 'rival' ? open.color : 'w');
  } else showArena(settings.arena);
  renderNew();
  pick(option);
}

/** Elige una opción: cambia la ilustración y lo que se cuenta de ella. */
function pick(next: Option): void {
  option = next;
  for (const button of find('shelf').querySelectorAll<HTMLElement>('[data-option]')) button.toggleAttribute('aria-current', button.dataset.option === next);
  for (const button of find('shelf').querySelectorAll('[aria-current]')) button.setAttribute('aria-current', 'true');
  // La partida a medias se ve en su escenario; las demás tapan el tablero, que deja de dibujarse.
  stage.resting = next !== 'seguir';
  const cover = find('cover');
  const old = [...cover.children];
  if (next === 'seguir') for (const one of old) one.classList.add('gone');
  else cover.insertAdjacentHTML('beforeend', coverHtml(next));
  setTimeout(() => { for (const one of old) one.remove(); }, 600);
  document.body.dataset.pick = next;
  find('title').textContent = OPTIONS[next];
  find('new').hidden = next !== 'jugar';
  find('offer').innerHTML = offerHtml(next);
}

function offerHtml(one: Option): string {
  const { games, open, pending } = lobby;
  const button = (go: string, text: string): string => `<button type="button" data-go="${go}">${text}</button>`;
  const card = (text: string, ...buttons: string[]): string => `<p>${text}</p><div class="answers">${buttons.join('')}</div>`;
  const lines = dueLines(study, dayOf()).length;
  const passed = ENDINGS.filter(({ id }) => study.endings[id]).length;
  const done = games.filter(({ result }) => result);
  const count = (kind: string): number => done.filter((game) => outcome(game) === kind).length;
  switch (one) {
    case 'jugar': return '';
    case 'seguir': {
      if (!open) return '';
      const mover = moverOf(open)!;
      const whose = open.mode === 'duo' ? `Le toca a ${escape(open.names[mover])}` : mover === open.color ? 'Te toca mover' : 'Le toca a tu rival';
      const who = open.mode === 'duo' ? `${escape(open.names.w)} contra ${escape(open.names.b)}` : `Contra ${LEVELS[open.level!].name}`;
      return card(`<b>${whose}</b>${who}, ${plural(Math.ceil(open.moves.length / 2), 'jugada', 'jugadas')}. ${when(open.created)}`, button('resume', 'Seguir la partida'));
    }
    case 'ejercicios': return card(pending > 0 ? `<b>${plural(pending, 'posición pendiente', 'posiciones pendientes')}</b>En todas fallaste. Encuentra algo mejor.` : '<b>Nada pendiente</b>Salen de los fallos de tus partidas contra la máquina.', button('drills', pending > 0 ? 'Empezar' : 'Ver ejercicios'));
    case 'aperturas': return card(lines > 0 ? `<b>${plural(lines, 'línea', 'líneas')} para repasar hoy</b>También puedes estudiar fichas o abrir el catálogo.` : 'Estudia las ideas de cada una, practícalas y busca entre 3865 líneas.', ...(lines > 0 ? [button('recall', 'Repasar')] : []), button('openings', 'Abrir el libro'));
    case 'finales': return card(`<b>${passed} de ${ENDINGS.length} superados</b>Quedan pocas figuras y no vale fallar.`, button('endings', 'Elegir final'));
    case 'partidas': return `${done.length > 0 ? `<div id="recent">${done.slice(0, 3).map((game) => `<button type="button" data-open="${game.id}">
      <span class="score ${outcome(game)}">${points(game)}</span><b>${game.mode === 'duo' ? `${escape(game.names.w)} contra ${escape(game.names.b)}` : `Contra ${LEVELS[game.level!].name}`}</b><small>${when(game.created)}</small></button>`).join('')}</div>` : '<p>Se guardan solas en cuanto empiezas a jugar.</p>'}<div class="answers">${button('games', games.length > 0 ? `Ver ${games.length === 1 ? 'la partida' : `las ${games.length}`}` : 'Abrir')}</div>`;
    case 'progreso': return card(done.length > 0 ? `<b>${plural(count('won'), 'victoria', 'victorias')} y ${plural(count('lost'), 'derrota', 'derrotas')}</b>Mira cómo cambian tus errores con el tiempo.` : 'Aquí verás tus resultados y si cada vez fallas menos.', button('progress', 'Ver progreso'));
    case 'ajustes': return card('Escenario, losetas, figuras, luz y efectos.', button('settings', 'Personalizar'));
  }
}

/** Entra en la opción elegida. En la de jugar, lleva a su botón. */
function enterOption(): void {
  (option === 'jugar' ? find('new').querySelector<HTMLElement>('.primary') : null)?.focus();
  if (option !== 'jugar') find('offer').querySelector<HTMLElement>('.answers button')?.click();
}

/** «Hoy a las 10:30», «Ayer a las 10:30» o la fecha. */
function when(time: number): string {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days > 1) return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' }).format(time);
  return `${days === 1 ? 'Ayer' : 'Hoy'} a las ${new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' }).format(time)}`;
}

const points = ({ result }: SavedGame): string => (!result ? 'Seguir' : result.winner ? { w: '1-0', b: '0-1' }[result.winner] : '½-½');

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

const levels = [1, 2, 3, 4, 5] as const satisfies readonly Level[];

/** Guarda los nombres escritos, que si no se perderían al volver a pintar el formulario. */
function keepNames(): void {
  if (settings.mode !== 'duo') return;
  const data = new FormData(find<HTMLFormElement>('new'));
  remember({ white: String(data.get('white')).trim(), black: String(data.get('black')).trim() });
}

/** La partida nueva se elige entera en la portada, y se recuerda para la próxima. */
function renderNew(): void {
  const radio = (name: string, value: string | number, on: boolean, body: string): string =>
    `<label><input type="radio" name="${name}" value="${value}" ${on ? 'checked' : ''} />${body}</label>`;
  const player = (color: Color, name: string, value: string): string =>
    `<label>${squareHtml('k', color)}<span class="unseen">Nombre de las ${SIDES[color]}</span><input name="${name}" maxlength="20" autocomplete="off" placeholder="${capital(SIDES[color])}" value="${escape(value)}" /></label>`;
  const { mode, side, level, rated } = settings;
  const kings = `<span class="square both">${figureHtml('k', 'w')}${figureHtml('k', 'b')}</span>`;
  find('new').innerHTML = `<fieldset class="modes"><legend class="unseen">Contra quién</legend>${radio('mode', 'rival', mode === 'rival', 'Contra la máquina')}${radio('mode', 'duo', mode === 'duo', 'Dos jugadores')}</fieldset>
    ${mode === 'rival' ? `<fieldset class="levels"><legend class="unseen">Nivel</legend>${levels.map((one) => radio('level', one, one === level, `${figureHtml(LEVEL_PIECES[one], 'b')}<b>${LEVELS[one].name}</b>`)).join('')}</fieldset>
    <p id="foe" aria-live="polite"><b>${LEVELS[level as Level].name}. </b>${LEVELS[level as Level].description}</p>
    <fieldset class="sides"><legend class="unseen">Tus figuras</legend>${radio('side', 'w', side === 'w', `${squareHtml('k', 'w')}Blancas`)}${radio('side', 'b', side === 'b', `${squareHtml('k', 'b')}Negras`)}${radio('side', 'random', side === 'random', `${kings}Al azar`)}</fieldset>
    <label class="switch"><input type="checkbox" role="switch" data-rated ${rated ? 'checked' : ''} /><span>Con valoración<small>Cada jugada tuya recibe su nota al momento</small></span></label>`
    : `<div class="players">${player('w', 'white', settings.white)}${player('b', 'black', settings.black)}<button type="button" data-go="swap" aria-label="Cambiar los colores">${iconHtml('swap')}</button></div>
    <p>Os turnáis en este dispositivo, y la cámara cambia de lado en cada jugada.</p>`}
    <button class="primary">Jugar</button>`;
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

let listed: readonly SavedGame[] = [];
async function showGames(): Promise<void> {
  show('games');
  drawer('<p>Buscando partidas…</p>');
  let games: SavedGame[];
  try {
    games = await listGames();
  } catch {
    if (screen === 'games') drawer('<p>Este navegador no deja guardar partidas. En una ventana privada es normal.</p>');
    return;
  }
  if (screen !== 'games') return;
  listed = games;
  picture(games[0]);
  const transfer = `<div class="transfer">${games.length > 0 ? '<button type="button" data-go="backup">Guardar copia</button>' : ''}<button type="button" data-go="restore">Importar copia</button>${games.length > 0 ? '<button type="button" data-go="pgn">Exportar en PGN</button>' : ''}</div>`;
  drawer(games.length === 0 ? `<p>Todavía no hay ninguna. Se guardan solas en cuanto empiezas a jugar.</p>${transfer}`
    : `${transfer}<ul class="games">${games.map((one) => `<li><button type="button" class="open" data-open="${one.id}">
        <span class="score ${outcome(one)}">${points(one)}</span>
        <span class="names"><small>Blancas</small><b>${escape(one.names.w)}</b><small>Negras</small><b>${escape(one.names.b)}</b></span>
        <span class="line">${opening(one)}</span><span class="book" data-book="${one.id}"></span>
        <small>${one.result ? `${capital(describeResult(one.result, one.names).detail)}. ` : ''}${when(one.created)}, ${plural(Math.ceil(one.moves.length / 2), 'jugada', 'jugadas')}${one.level ? `, nivel ${LEVELS[one.level].name}` : ''}</small></button>
        <button type="button" data-export="${one.id}" aria-label="Exportar en PGN la partida de ${escape(one.names.w)} contra ${escape(one.names.b)}">${iconHtml('save')}</button>
        <button type="button" data-delete="${one.id}" aria-label="Borrar la partida de ${escape(one.names.w)} contra ${escape(one.names.b)}">${iconHtml('trash')}</button></li>`).join('')}</ul>`);
  try {
    await loadCatalog();
  } catch {
    return;
  }
  for (const box of find('drawer').querySelectorAll<HTMLElement>('[data-book]')) {
    const one = listed.find(({ id }) => id === box.dataset.book);
    try {
      // Ninguna línea del catálogo pasa de 36 medias jugadas.
      if (one) box.textContent = describeOpening(Game.replay(one.moves.slice(0, 40), one.startFen));
    } catch { /* Una partida dañada se queda sin nombre. */ }
  }
}

/** Entrega un fichero como una descarga. */
function download(name: string, text: string, type: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  // Algunos navegadores leen el enlace un poco después del clic.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
const today = (): string => new Intl.DateTimeFormat('sv').format(new Date());

function exportGame(id: string): void {
  const one = listed.find((candidate) => candidate.id === id);
  if (!one) return;
  try {
    download(`jaque-${new Intl.DateTimeFormat('sv').format(one.created)}.pgn`, toPgn(one), 'application/x-chess-pgn');
  } catch {
    say('Esa partida está dañada y no se puede exportar');
  }
}

/** Junta las partidas de una copia con las que hay. */
function restore(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.addEventListener('change', async () => {
    const [file] = input.files ?? [];
    if (!file) return;
    try {
      const { games, study: theirs, damaged } = readBackup(await file.text());
      const { changed, added } = merge(await listGames(), games);
      for (const one of changed) await saveGame(one);
      const before = JSON.stringify(study);
      learn(mergeStudy(study, theirs));
      const studied = JSON.stringify(study) !== before;
      if (screen === 'games') await showGames();
      const updated = changed.length - added;
      const parts = [added > 0 ? plural(added, 'partida nueva', 'partidas nuevas') : '', updated > 0 ? plural(updated, 'actualizada', 'actualizadas') : '', studied ? 'lo que has estudiado' : ''].filter(Boolean);
      await ask(`<h2>Copia importada</h2><p>${parts.length > 0 ? `${parts.join(' y ')}.` : 'Ya lo tenías todo.'}${damaged > 0 ? ` ${plural(damaged, 'partida dañada', 'partidas dañadas')} sin importar.` : ''}</p>`, { close: 'Cerrar' });
    } catch (error) {
      await ask(`<h2>No se ha podido importar</h2><p>${escape(error instanceof Error ? error.message : 'Error desconocido')}.</p>`, { close: 'Cerrar' });
    }
  });
  input.click();
}

function showSettings(): void {
  if (screen !== 'settings') {
    show('settings');
    if (!saved) void attract();
  }
  drawer('<div class="tabs" role="tablist"></div><div class="options" role="tabpanel"></div>');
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
    games: () => void showGames(), drills: () => void drill(), openings: () => void showOpenings(), endings: showEndings, progress: () => void showProgress(),
    recall: () => void recall(), learn: learnSheet, settings: showSettings, back,
    resume: () => void openSaved(lobby.open!.id),
    menu: home, restore,
    backup: () => download(`jaque-copia-${today()}.json`, toBackup(listed, study), 'application/json'),
    pgn: () => download(`jaque-partidas-${today()}.pgn`, allToPgn(listed), 'application/x-chess-pgn'),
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
    branch, retry, unrate,
    swap: () => {
      const [white, black] = ['white', 'black'].map((name) => find('new').querySelector<HTMLInputElement>(`[name="${name}"]`)!);
      [white!.value, black!.value] = [black!.value, white!.value];
    },
  };
  document.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-go],[data-at],[data-open],[data-delete],[data-export],[data-tab],[data-set],[data-act],[data-next],[data-step],[data-line],[data-first],[data-sound],[data-practice],[data-sheet],[data-sheet-line],[data-pitfall],[data-forget],[data-ending]');
    const chart = (event.target as HTMLElement).closest('#chart');
    if (chart && replay !== null) {
      const { left, width } = chart.getBoundingClientRect();
      stop();
      void seek(Math.round((event.clientX - left) / width * game.moves.length));
    }
    if (!target) return;
    const { go, at, open, delete: gone, export: sent, tab: nextTab, set, act, practice, forget, ending } = target.dataset;
    if (screen === 'openings' && catalog && browse(catalog, target.dataset)) explore();
    if (practice) practiseLine(practice as Color);
    if (ending) practiseEnding(ending);
    if (forget) {
      learn(removeLine(study, forget));
      renderBook();
      find('book').querySelector('details')?.setAttribute('open', '');
    }
    if (act) void lesson?.act(act);
    if (go) actions[go]?.();
    else if (at) { stop(); void seek(Number(at)); }
    else if (open) void openSaved(open);
    else if (sent) exportGame(sent);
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
  // Con el ratón, señalar una ficha la elige y pulsarla entra. Con el dedo, el primer toque elige y el segundo entra.
  const shelf = find('shelf');
  const optionOf = (event: Event): Option | undefined => (event.target as HTMLElement).closest<HTMLElement>('[data-option]')?.dataset.option as Option | undefined;
  let chosen = false;
  let mouse = '';
  document.addEventListener('pointermove', (event) => {
    const spot = `${event.screenX} ${event.screenY}`;
    // Si el menú aparece bajo un ratón quieto, el navegador también avisa, pero no se ha señalado nada.
    const still = spot === mouse;
    mouse = spot;
    const next = (event.target as Element).closest?.('#shelf') ? optionOf(event) : undefined;
    if (event.pointerType === 'mouse' && !still && next && next !== option) pick(next);
  });
  shelf.addEventListener('pointerdown', (event) => { chosen = optionOf(event) === option; });
  shelf.addEventListener('focusin', (event) => {
    const next = optionOf(event);
    if (next && next !== option) pick(next);
  });
  shelf.addEventListener('click', (event) => {
    const next = optionOf(event);
    if (!next) return;
    // Con el teclado no hay toque previo, y el foco ya la había elegido.
    if (chosen || event.detail === 0) enterOption();
    else if (next !== option) pick(next);
    chosen = false;
  });
  shelf.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    const buttons = [...shelf.querySelectorAll<HTMLElement>('button')];
    buttons[(buttons.indexOf(document.activeElement as HTMLElement) + step + buttons.length) % buttons.length]!.focus();
  });
  document.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.matches('[data-follow]')) remember({ follow: target.checked });
    else if (target.matches('[data-rated]')) remember({ rated: target.checked });
    else if (target.form?.id === 'new' && target.type === 'radio') {
      const { name, value } = target;
      keepNames();
      remember({ [name]: name === 'level' ? Number(value) : value });
      renderNew();
      find('new').querySelector<HTMLElement>(`[name="${name}"]:checked`)!.focus();
    }
  });
  document.addEventListener('input', ({ target }) => {
    if ((target as HTMLElement).id !== 'search') return;
    view.query = (target as HTMLInputElement).value;
    renderBook();
  });
  // En «Mis partidas», «Progreso» y «Finales», el diagrama enseña lo que se señala.
  for (const event of ['pointerover', 'focusin'] as const) document.addEventListener(event, ({ target }) => {
    const pointed = (target as HTMLElement).closest?.<HTMLElement>('#drawer [data-open], [data-ending]')?.dataset;
    if (!pointed) return;
    if (pointed.column) find('column').textContent = `${pointed.column}.`;
    if (pointed.ending) paintEnding(pointed.ending);
    const id = pointed.open;
    if (id && id !== find('diagram').dataset.id) {
      find('diagram').dataset.id = id;
      picture(listed.find((one) => one.id === id));
    }
  });
  document.addEventListener('submit', (event) => {
    if ((event.target as HTMLElement).id !== 'new') return;
    event.preventDefault();
    if (settings.mode === 'duo') {
      keepNames();
      const names = { w: settings.white || 'Blancas', b: settings.black || 'Negras' };
      // Con el mismo nombre no se sabría quién ha ganado.
      if (names.w === names.b) names.b += ' 2';
      tally = {};
      begin({ mode: 'duo', color: 'w', level: null, names });
    } else {
      const { level, side } = settings;
      if (!isLevel(level)) return;
      const color: Color = side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
      begin(againstMachine(color));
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
  find('pieces').innerHTML = flatSymbols();
  const response = await fetch(`${BASE}figures.bin`);
  if (!response.ok) throw new Error('no se han podido cargar las figuras');
  stage = new Stage(new Renderer(find<HTMLCanvasElement>('board'), await response.arrayBuffer()), (moves, dropped) => void choose(moves, dropped), announce);
  listen();
  home();
  find('loading').remove();
  if (import.meta.env.PROD) void navigator.serviceWorker?.register(`${BASE}sw.js`);
} catch (error) {
  find('loading').textContent = `No se puede abrir Jaque: ${error instanceof Error ? error.message : 'error desconocido'}.`;
}
