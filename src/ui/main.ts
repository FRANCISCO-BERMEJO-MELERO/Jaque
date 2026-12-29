/// <reference types="vite/client" />
import { LEVELS, hint, isLevel, rivalMove } from '../engine/rival.ts';
import type { Level } from '../engine/rival.ts';
import { Stockfish } from '../engine/stockfish.ts';
import { addMark, createGame, describeResult, openGame, resign, undoCount, updateGame } from '../games/record.ts';
import type { NewGame, Result, SavedGame } from '../games/record.ts';
import { progressOf } from '../games/progress.ts';
import { deleteGame, listGames, saveGame } from '../games/store.ts';
import { addLines, answerChapter, answerLine, dayOf, dueChapters, dueLines, finishLesson, lineKey, loadStudy, mergeStudy, passChallenge, passEnding, removeLine, saveStudy, toggleLearned } from '../games/study.ts';
import type { Study } from '../games/study.ts';
import { allToPgn, merge, readBackup, toBackup, toPgn } from '../games/transfer.ts';
import { Game, formatFen, opposite, parseSan, parseUci, squareName, toUci } from '../rules/index.ts';
import type { Color, Move, PieceType, Square } from '../rules/index.ts';
import type { Catalog } from '../openings/catalog.ts';
import { CHALLENGES, PER_WORLD, WORLDS, currentOf, worldOf } from '../challenges/challenges.ts';
import { CHAPTERS, HELPED, SLIPS, basePassed, chapterOf, examTasks, isPassed, lessonKey, nextChapter, pawnRow, reviewTasks, skipTasks } from '../course/course.ts';
import { ENDINGS } from '../endings/endings.ts';
import { drillsOf } from '../review/drills.ts';
import { Reviewer, worstMoves } from '../review/review.ts';
import { faultsOf, topicOf } from '../review/topics.ts';
import type { Mark, Verdict } from '../review/review.ts';
import { Board, calm } from '../board/board.ts';
import { symbols } from '../board/drawings.ts';
import { ChallengeLesson } from './challenge.ts';
import { atlasHtml, examPassed, panelHtml, runRound } from './course.ts';
import { EndingLesson } from './ending.ts';
import { atIndex, bookHtml, browse, frameHtml, lineName, view, viewed } from './explorer.ts';
import { DrillLesson } from './lessons.ts';
import type { Lesson, Table } from './lessons.ts';
import { mapHtml } from './map.ts';
import { capturedBy, materialLead } from './material.ts';
import { PIECE_NAMES, figureHtml, iconHtml, pieceName, shadeHtml } from './pieces.ts';
import { PracticeLesson } from './practice.ts';
import { progressHtml } from './progress.ts';
import { flipHtml, remember, settings, settingsHtml } from './settings.ts';

const BASE = import.meta.env.BASE_URL;
const SIDES: Readonly<Record<Color, string>> = { w: 'blancas', b: 'negras' };
/** La figura de cada nivel: cuanto más vale, más fuerte juega. */
const LEVEL_PIECES: Readonly<Record<Level, PieceType>> = { 1: 'p', 2: 'n', 3: 'b', 4: 'r', 5: 'q' };
const find = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const capital = (text: string): string => text[0]!.toUpperCase() + text.slice(1);
const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

const engine = new Stockfish(() => new Worker(`${BASE}stockfish/stockfish-19-lite-single.js`));
let board: Board;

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
const seat = (): Color => (saved?.mode === 'duo' && settings.flip && replay === null && !over() ? game.position.turn : saved?.color ?? 'w');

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
  show('play');
  refresh();
  board.face(seat());
  board.set(game.position, game.moves.at(-1) ?? null, canPlay(), entrance);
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
  await board.play(move, { playable: canPlay(), dropped });
  if (mine !== turn) return;

  const { result } = saved;
  if (result) return finish(result, mover);
  void board.turn(seat());
  void think();
}

async function finish(result: Result, mover: Color): Promise<void> {
  const mine = turn;
  if (!saved) return;
  if (saved.mode === 'duo') {
    const key = result.winner ? saved.names[result.winner] : '';
    if (key) tally = { ...tally, [key]: (tally[key] ?? 0) + 1 };
  }
  if (result.reason === 'checkmate') await board.finish(opposite(mover));
  if (mine !== turn || !saved) return;
  const { title, detail } = describeResult(result, saved.names);
  const { names } = saved;
  const score = saved.mode === 'duo' ? `<p class="score">${[names.w, names.b].map((name) => `<span>${escape(name)} <b>${tally[name] ?? 0}</b></span>`).join('')}</p>` : '';
  const answer = await ask(`${shadeHtml('k')}<h2>${escape(title)}</h2><p>${capital(detail)}, en ${plural(Math.ceil(game.moves.length / 2), 'jugada', 'jugadas')}.</p>${score}`,
    { rematch: 'Revancha', review: 'Repetir la partida', menu: 'Menú' }, `ending ${result.winner ?? 'draw'}`);
  if (mine !== turn || !saved) return;
  if (answer === 'rematch') {
    // En la revancha se cambian los colores.
    begin({ mode: saved.mode, level: saved.level, rated: saved.rated, color: opposite(saved.color), names: { w: saved.names.b, b: saved.names.w } });
  } else if (answer === 'menu') home();
  else {
    replay = game.moves.length;
    refresh();
    board.face(seat());
    board.set(game.position, game.moves.at(-1) ?? null, false);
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
    await play(parseUci(game.position, uci));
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
  board.go(game.position, game.moves.at(-1) ?? null, canPlay());
  void board.turn(seat());
  refresh();
}

/** La primera vez señala la figura; la segunda, también la casilla. */
async function help(): Promise<void> {
  if (!canPlay()) return;
  if (clue) {
    board.hint(clue.from, clue.to);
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
    board.hint(move.from);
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
    ? await ask(`<h2>${saved.mode === 'duo' ? `¿Abandona ${escape(saved.names[loser])}?` : '¿Abandonas?'}</h2><p>La partida contará como perdida.</p>`, { yes: 'Abandonar', no: 'Seguir jugando' })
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
  mistake: ['Error', '?'], blunder: ['Error grave', '??'], doubtful: ['Dudosa', '·'], neutral: ['Sin nota', '–'],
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
    write(find('verdict'), `${lesson.html}<div>${Object.entries(lesson.buttons).map(([name, text]) => `<button type="button" data-act="${name}">${text}</button>`).join('')}</div>`);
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
    const topic = failed && (mode === 'duo' || turnOf(ply) === color) ? topicOf(mark.comment) : undefined;
    if (topic) buttons.push(`<button type="button" data-study="${topic}">Estudiarlo: ${chapterOf(topic)!.name}</button>`);
    if (!judging) {
      const worst = worstMoves(marks, turnOf, mode === 'duo' ? null : color);
      if (worst.length > 0) parts.push(`<p class="worst"><span>Lo que más costó:</span> ${worst.map((at) => `<button type="button" data-at="${at + 1}" ${at === ply ? 'aria-current="true"' : ''}>${nameOf(game, at)}</button>`).join('')}</p>`);
      else if (marks.length > 0 && marks.every(Boolean)) parts.push('<p class="worst">Sin errores que destacar.</p>');
    }
  }
  // Justo tras el comentario: más abajo no se verían sin desplazarse.
  if (buttons.length > 0) parts.splice(1, 0, `<div>${buttons.join('')}</div>`);
  write(find('verdict'), parts.join(''));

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

const written = new WeakMap<HTMLElement, string>();
/** Escribe solo si cambia: rehacer algo sin motivo se comería los toques en sus botones. */
function write(box: HTMLElement, html: string): void {
  if (written.get(box) === html) return;
  written.set(box, html);
  box.innerHTML = html;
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
  show('play');
  refresh();
  board.face(next.color);
  board.set(game.position, null, canPlay());
  await next.start(table);
  if (!current.signal.aborted) settle();
}

/** Deja el tablero como dice la lección. */
function settle(): void {
  board.go(game.position, game.moves.at(-1) ?? null, canPlay());
  board.hint(...lesson!.arrow);
  refresh();
}

async function animate(move: Move, dropped = false): Promise<void> {
  game.play(move);
  refresh();
  await board.play(move, { playable: false, dropped });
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
  show('openings');
  paintOpening();
  drawer('<p>Abriendo el catálogo…</p>');
  // Construirlo bloquea la página unas décimas: se espera a que las mitades terminen de correrse.
  if (!catalog && !calm()) await wait(600);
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

/** Por dónde iba la lista: al volver de una apertura se sigue en el mismo sitio. */
let indexTop = 0;

/** Después de pulsar un botón del catálogo. */
function explore(): void {
  find<HTMLInputElement>('search').value = view.query;
  renderBook();
  if (view.query) return;
  body().scrollTop = atIndex() ? indexTop : 0;
  // El botón pulsado ya no existe: el foco pasa a la jugada en la que se está o al título.
  const heading = find('page').querySelector<HTMLElement>('h2');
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
  show('endings');
  drawer(`<p>Practica contra la mejor defensa. Cada uno tiene tres posiciones.</p><div class="list endings">${ENDINGS.map(({ id, title, how, color, pieces }) =>
    `<button type="button" class="choice" data-ending="${id}"><span class="set">${figureHtml('k', color)}${pieces.map((type) => figureHtml(type, color)).join('')}</span><span><b>${title}</b><small>${how}</small>${study.endings[id] ? `<small class="won">✓ Superado en ${plural(study.endings[id], 'jugada', 'jugadas')}</small>` : ''}</span></button>`).join('')}</div>`);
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

// Retos

/** `from` es el reto que se acaba de superar: el rey sale de ahí y sube hasta el siguiente. */
function showMap(from?: number): void {
  leave();
  saved = null;
  show('challenges');
  drawer(mapHtml(study.challenges));
  const map = body();
  const last = map.querySelector<HTMLElement>(`[data-challenge="${from ?? currentOf(study.challenges)}"]`) ?? map.querySelector<HTMLElement>(`[data-challenge="${CHALLENGES.length - 1}"]`)!;
  last.scrollIntoView({ block: 'center' });
  const walker = map.querySelector<HTMLElement>('.walker');
  const next = walker?.parentElement!.querySelector<HTMLElement>('.node');
  if (from === undefined || !walker || !next || next === last || Number(next.dataset.challenge) !== from + 1 || calm()) return;
  const [start, end] = [last.getBoundingClientRect(), next.getBoundingClientRect()];
  const [x, y] = [start.left + start.width / 2 - end.left - end.width / 2, start.top - end.top];
  walker.animate([
    { transform: `translate(${x}px, ${y}px)` },
    { transform: `translate(${x / 2}px, ${y / 2 - 50}px)`, easing: 'ease-in' },
    { transform: 'none' },
  ], { duration: 700, delay: 450, fill: 'backwards', easing: 'ease-out' });
  next.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function tryChallenge(index: number): void {
  // Volver al mapa sin superarlo no mueve al rey.
  let solved = false;
  void teach(new ChallengeLesson(index, {
    onSolved: (stars) => {
      solved = !study.challenges[CHALLENGES[index]!.id];
      learn(passChallenge(study, CHALLENGES[index]!.id, stars));
    },
    onNext: () => tryChallenge(index + 1),
    onMap: () => showMap(solved ? index : undefined),
  }));
}

// Curso

/** La casilla elegida en el tablero del curso. */
let square: number | undefined;
const dueNow = (): string[] => dueChapters(study, dayOf()).filter((id) => chapterOf(id));

/** `risen` es la columna del peón que acaba de avanzar. */
function showCourse(risen?: number): void {
  leave();
  saved = null;
  show('course');
  square ??= CHAPTERS.indexOf(nextChapter(study.course) ?? CHAPTERS[0]!);
  drawer('<div class="panel"></div><div class="atlas"></div>');
  drawCourse();
  if (risen === undefined || calm()) return;
  const pawn = body().querySelector<HTMLElement>(`[data-square="${Math.min(pawnRow(study.course, risen), 7) * 8 + risen}"] .pawn`);
  pawn?.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(100%)', offset: 0.35 }, { transform: 'none' }], { duration: 1100, easing: 'cubic-bezier(.2, .8, .2, 1)' });
}

function drawCourse(): void {
  body().querySelector('.panel')!.innerHTML = panelHtml(study.course, CHAPTERS[square!]!, dueNow().length, lobby.faults[CHAPTERS[square!]!.id] ?? 0);
  body().querySelector('.atlas')!.innerHTML = atlasHtml(study.course, square!);
}

function pickSquare(to: number): void {
  square = to;
  drawCourse();
  body().querySelector<HTMLElement>('.atlas [aria-current]')!.focus({ preventScroll: true });
  body().scrollTop = 0;
}

/** Qué tanda de posiciones sale en el próximo examen o repaso. */
let round = Math.floor(Math.random() * 1000);

function startLesson(which: number | 'exam'): void {
  const one = CHAPTERS[square!]!;
  if (which === 'exam') {
    const tasks = examTasks(one, round++);
    runRound({
      title: 'Examen', tasks, helped: 0, exam: true, teach: (next) => void teach(next), onLeave: () => showCourse(),
      onEnd: (missed) => void (async () => {
        const passed = examPassed(missed);
        const [fresh, base] = [passed && !isPassed(study.course, one), basePassed(study.course)];
        if (passed) learn(answerChapter(study, one.id, true, dayOf()));
        if (fresh) square = CHAPTERS.indexOf(nextOf(one));
        showCourse(fresh && one.row > 0 ? one.column : undefined);
        const crowned = fresh && one.row === 7;
        const said = crowned ? ['Peón coronado', 'Has terminado la columna entera.'] : passed ? ['Aprobado', !base && basePassed(study.course) ? 'Ya sabes mover todo: salen los peones.' : 'Volverá a salir dentro de unos días para que no se te olvide.']
          : ['Casi', `Has fallado ${missed} de ${tasks.length} y se permite ${SLIPS}. Repasa las lecciones y vuelve a probar.`];
        if (fresh || !passed) await ask(`<h2>${said[0]}</h2><p>${said[1]}</p>`, { ok: 'Seguir' });
      })(),
    });
    return;
  }
  const lessonOf = one.lessons[which]!;
  runRound({
    title: lessonOf.name, demo: lessonOf.demo, tasks: lessonOf.tasks, helped: HELPED, exam: false, teach: (next) => void teach(next), onLeave: () => showCourse(),
    onEnd: () => void (async () => {
      learn(finishLesson(study, lessonKey(one, which)));
      const more = which + 1 < one.lessons.length;
      showCourse();
      const answer = await ask(`<h2>Lección hecha</h2><p>${more ? `La siguiente: ${one.lessons[which + 1]!.name}.` : 'Ya solo queda el examen.'}</p>`, { next: more ? 'Seguir' : 'Hacer el examen', course: 'Curso' });
      if (answer === 'next' && screen === 'course') startLesson(more ? which + 1 : 'exam');
    })(),
  });
}

/** Tras aprobar, el siguiente de su columna; si era el último, lo primero que quede. */
function nextOf(one: typeof CHAPTERS[number]): typeof one {
  const above = CHAPTERS[(one.row + 1) * 8 + one.column];
  return one.row > 0 && above ? above : nextChapter(study.course) ?? one;
}

/** La prueba para saltarse la primera fila. */
function skipBase(): void {
  runRound({
    title: 'Prueba', tasks: skipTasks(), helped: 0, exam: true, teach: (next) => void teach(next), onLeave: () => showCourse(),
    onEnd: (missed) => {
      const passed = examPassed(missed);
      if (passed) {
        learn(CHAPTERS.slice(0, 8).reduce((all, { id }) => answerChapter(all, id, true, dayOf()), study));
        square = undefined;
      }
      showCourse();
      void ask(passed ? '<h2>Prueba superada</h2><p>Primera fila aprobada: salen los peones.</p>' : `<h2>Casi</h2><p>Has fallado ${missed} de 8 y se permite ${SLIPS}. Mira en la primera fila lo que no te haya salido.</p>`, { ok: 'Seguir' });
    },
  });
}

/** Repasa los capítulos que tocan hoy, de uno en uno. */
function revise(): void {
  const [id] = dueNow();
  if (!id) return showCourse();
  const one = chapterOf(id)!;
  runRound({
    title: `Repaso: ${one.name}`, tasks: reviewTasks(one, round++), helped: 0, exam: true, teach: (next) => void teach(next), onLeave: () => showCourse(),
    onEnd: (missed) => {
      learn(answerChapter(study, id, missed === 0, dayOf()));
      revise();
    },
  });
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
  const latest = find('page').querySelectorAll<HTMLElement>('[data-column]');
  picture(games.find(({ id }) => id === latest[latest.length - 1]?.dataset.open));
}

// Repetición

let playing = 0;
async function seek(to: number): Promise<void> {
  if (replay === null) return;
  const from = replay;
  replay = Math.max(0, Math.min(game.moves.length, to));
  const position = game.positions[replay]!;
  refresh();
  if (replay === from + 1) await board.play(game.moves[from]!, { playable: false });
  else if (replay !== from) board.go(position, game.moves[replay - 1] ?? null, false);
}

async function autoplay(): Promise<void> {
  const mine = ++playing;
  if (replay === game.moves.length) await seek(0);
  refresh();
  await wait(500);
  while (mine === playing && replay !== null && replay < game.moves.length) {
    await seek(replay + 1);
    if (mine !== playing || replay === null) return;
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

/** Contra la máquina, el rival se llama como su nivel, que es lo que se elige. */
const called = (one: SavedGame, color: Color): string => (one.mode === 'rival' && one.level !== null && color !== one.color ? LEVELS[one.level].name : one.names[color]);

function plate(color: Color): void {
  const element = find(`plate-${color}`);
  const view = replay === null ? game : Game.replay(game.notation('en').slice(0, replay), saved!.startFen);
  const pieces = capturedBy(view)[color];
  const lead = materialLead(view.position, color);
  const name = called(saved!, color);
  const shade = isRival(color) && saved!.level ? LEVEL_PIECES[saved!.level] : 'k';
  write(element, `${shadeHtml(shade)}<b style="--letters:${Math.max(name.length, 4)}"><span>${escape(name)}</span></b>${name === capital(SIDES[color]) ? '' : `<small>${capital(SIDES[color])}</small>`}`
    + `<span class="captured" role="img" aria-label="${pieces.length ? `Ha capturado: ${pieces.map((type) => PIECE_NAMES[type]).join(', ')}` : 'Sin capturas'}">`
    + `${pieces.map((type) => figureHtml(type, opposite(color))).join('')}${lead > 0 ? `<i>+${lead}</i>` : ''}</span>`);
  element.classList.toggle('active', !over() && game.status.kind === 'playing' && replay === null && game.position.turn === color);
}

/** Qué pasa en la partida, dicho a quien la juega. */
function statusText(): string {
  if (lesson) return lesson.title;
  if (saved!.result) return (({ title, detail }) => `${title} ${detail}`)(describeResult(saved!.result, saved!.names));
  const { status, position } = game;
  const check = status.kind === 'playing' && status.check;
  if (saved!.mode === 'duo') {
    const name = saved!.names[position.turn];
    // Sin nombres escritos se habla de los colores.
    if (name === capital(SIDES[position.turn])) return check ? `Jaque a las ${SIDES[position.turn]}` : `Mueven ${SIDES[position.turn]}`;
    return `${check ? 'Jaque a' : 'Mueve'} ${name}`;
  }
  if (isRival(position.turn)) return check ? 'Le das jaque' : 'Pensando…';
  return check ? 'Te dan jaque' : 'Te toca';
}

function refresh(): void {
  if (!saved) return;
  // En el ordenador los mandos no cambian de lado; en el móvil, abajo está quien mueve.
  document.body.dataset.own = saved.mode === 'duo' ? 'w' : saved.color;
  document.body.dataset.near = seat();
  plate('w');
  plate('b');
  const at = replay ?? game.moves.length;
  const { turn: opener, fullmoveNumber } = game.positions[0]!;
  // Si empezaron las negras, su primera jugada va en su columna.
  const skip = opener === 'b' ? 1 : 0;
  find('moves').innerHTML = (skip && game.moves.length > 0 ? `<span>${fullmoveNumber}.</span><span>…</span>` : '') + game.notation('es').map((text, index) =>
    `${(index + skip) % 2 === 0 ? `<span>${fullmoveNumber + (index + skip) / 2}.</span>` : ''}<button type="button" data-at="${index + 1}" ${replay === null ? 'disabled' : ''} ${index + 1 === at ? 'aria-current="true"' : ''}>${text}${saved!.marks?.[index] ? signHtml(saved!.marks[index]) : ''}</button>`).join('');
  drawNote();
  const { status } = game;
  const said = statusText();
  if (find('status').textContent !== said) find('status').textContent = said;
  find('status').classList.toggle('check', !lesson && status.kind === 'playing' && status.check);
  document.body.dataset.mode = lesson ? 'lesson' : replay !== null ? 'replay' : saved.mode;
  find<HTMLButtonElement>('undo').disabled = replay !== null || undoCount(saved, game) === 0;
  find<HTMLButtonElement>('hint').disabled = !canPlay() || search !== null;
  find('hint').textContent = clue ? 'Ver la jugada' : 'Pista';
  for (const id of ['first', 'previous']) find<HTMLButtonElement>(id).disabled = at === 0;
  for (const id of ['next', 'last']) find<HTMLButtonElement>(id).disabled = at === game.moves.length;
  const running = document.body.classList.contains('playing');
  find('autoplay').ariaLabel = running ? 'Parar' : 'Reproducir';
  find('autoplay').querySelector('use')!.setAttribute('href', running ? '#i-stop' : '#i-play');
  // Al final: en el móvil, el hueco de la lista depende de lo que ocupe el estado.
  find('moves').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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

type Screen = 'menu' | 'new' | 'games' | 'course' | 'challenges' | 'openings' | 'endings' | 'progress' | 'settings' | 'play';
let screen: Screen = 'menu';
/** La mitad abierta en el menú: jugar o aprender. */
let half: 'white' | 'black' = 'white';
/** La partida que enseña el tablero en una lista, para no volver a pintarla al señalarla. */
let pictured: string | undefined;

/** El color de cada pantalla dice dónde se está: blanco, jugar; negro, aprender; rojo, lo propio. */
const TONES: Readonly<Record<Screen, string>> = {
  menu: 'menu', play: 'play', new: 'white', course: 'black', challenges: 'black', openings: 'black', endings: 'black', games: 'red', progress: 'red', settings: 'red',
};

function show(next: Screen): void {
  const moving = next !== screen;
  const box = find('board');
  const before = box.getBoundingClientRect();
  screen = next;
  if (TONES[next] === 'white' || TONES[next] === 'black') half = TONES[next] as typeof half;
  Object.assign(document.body.dataset, { screen: next, tone: TONES[next], half });
  if (next !== 'play') stop();
  pictured = undefined;
  board.active = next === 'play';
  box.ariaLabel = next === 'play' ? 'Tablero. Muévete con las flechas y pulsa Intro para elegir figura y destino.' : 'Tablero';
  const page = find('page');
  page.hidden = next === 'play' || next === 'menu';
  if (page.hidden) page.replaceChildren();
  if (!moving || calm()) return;
  // El tablero viaja de donde estaba a su sitio nuevo. Se mide al final, cuando la pantalla ya está escrita.
  queueMicrotask(() => {
    const after = box.getBoundingClientRect();
    if (after.width === 0) return;
    const from = before.width > 0
      ? { transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width})` }
      : { transform: 'translateY(6%) scale(.94)', opacity: 0 };
    box.animate([{ transformOrigin: '0 0', ...from }, { transformOrigin: '0 0', transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  });
}

const TITLES: Partial<Record<Screen, string>> = { games: 'Mis partidas', course: 'Curso', challenges: 'Retos', openings: 'Aperturas', endings: 'Finales', progress: 'Progreso', settings: 'Personalizar' };

/** Escribe la pantalla actual. Si solo cambia su contenido, la cabecera se queda quieta. */
function drawer(body: string): void {
  const page = find('page');
  const title = screen === 'new' ? (settings.mode === 'rival' ? 'Contra la máquina' : 'Dos jugadores') : TITLES[screen]!;
  if (page.dataset.title !== title || !page.firstElementChild) {
    page.dataset.title = title;
    page.innerHTML = `<header><button type="button" data-go="back">${iconHtml('back')}${saved ? 'Partida' : 'Menú'}</button><h2 tabindex="-1">${title}</h2></header><div class="body"></div>`;
    page.querySelector('h2')!.focus({ preventScroll: true });
  }
  page.querySelector('.body')!.innerHTML = body;
}
const body = (): HTMLElement => find('page').querySelector<HTMLElement>('.body')!;

function home(): void {
  if (screen === 'play') half = lesson ? 'black' : 'white';
  leave();
  saved = null;
  show('menu');
  void openMenu();
}

/** Enseña una partida en el tablero, vista desde quien la juega; sin partida, la posición inicial. */
function picture(one?: SavedGame): void {
  const near = one ? (one.mode === 'rival' ? one.color : 'w') : 'w';
  let current = new Game();
  try {
    if (one) current = openGame(one);
  } catch { /* Una partida dañada se queda en la posición inicial. */ }
  paint(current, near, one ? `Partida de ${one.names.w} contra ${one.names.b}` : 'Posición inicial');
}

function paint(current: Game, near: Color, title: string): void {
  board.face(near);
  board.go(current.position, current.moves.at(-1) ?? null, false);
  find('board').ariaLabel = title;
}

/** A quién le toca, o nada si la partida está dañada. */
function moverOf(one: SavedGame): Color | undefined {
  try {
    return openGame(one).position.turn;
  } catch {
    return undefined;
  }
}

/** La partida a medias, si la hay, los ejercicios que quedan y los errores propios de cada capítulo del curso. */
let lobby: { open: SavedGame | null; pending: number; faults: Readonly<Record<string, number>> } = { open: null, pending: 0, faults: {} };

async function openMenu(): Promise<void> {
  renderMenu();
  let games: SavedGame[] = [];
  try {
    games = await listGames();
  } catch { /* Sin partidas guardadas quedan las demás opciones. */ }
  const [latest] = games;
  const open = latest && !latest.result && latest.moves.length > 0 && moverOf(latest) ? latest : null;
  lobby = { open, pending: drillsOf(games).filter(({ solved }) => !solved).length, faults: faultsOf(games) };
  if (screen === 'menu') renderMenu();
}

function renderMenu(): void {
  const option = (go: string, text: string, detail = '', count = 0): string =>
    `<button type="button" data-go="${go}"><span>${text}${count > 0 ? `<b>${count}</b>` : ''}</span>${detail ? `<small>${detail}</small>` : ''}</button>`;
  const { open, pending } = lobby;
  const mover = open && moverOf(open)!;
  const whose = !open ? '' : open.mode === 'duo' ? `Mueve ${escape(open.names[mover!])}` : mover === open.color ? 'Te toca' : 'Le toca a tu rival';
  const due = dueLines(study, dayOf()).length;
  write(document.querySelector<HTMLElement>('#white nav')!, (open ? option('resume', open.mode === 'duo' ? `Seguir ${escape(open.names.w)} y ${escape(open.names.b)}` : `Seguir contra ${LEVELS[open.level!].name}`,
    `${whose}. ${plural(Math.ceil(open.moves.length / 2), 'jugada', 'jugadas')}, ${when(open.created).toLowerCase()}`) : '') + option('rival', 'Contra la máquina') + option('duo', 'Dos jugadores'));
  const [toRevise, upcoming] = [dueNow().length, nextChapter(study.course)];
  const at = currentOf(study.challenges);
  const stage = at === CHALLENGES.length ? 'Los has superado todos' : `Mundo ${worldOf(at) + 1}: ${WORLDS[worldOf(at)]!.name}, ${at % PER_WORLD === PER_WORLD - 1 ? 'reto final' : `reto ${at % PER_WORLD + 1}`}`;
  write(document.querySelector<HTMLElement>('#black nav')!, option('course', 'Curso', toRevise > 0 ? 'Capítulos que toca repasar hoy' : upcoming ? `Te toca: ${upcoming.name}` : '', toRevise) + option('challenges', 'Retos', stage) + option('drills', 'Ejercicios', pending > 0 ? 'Posiciones en las que fallaste' : '', pending)
    + option('openings', 'Aperturas', due > 0 ? 'Líneas que toca repasar hoy' : '', due) + option('endings', 'Finales'));
}

/** Abre una mitad del menú; desde una sección, la franja lleva al menú por ese lado. */
function openHalf(next: typeof half): void {
  half = next;
  if (screen === 'menu') document.body.dataset.half = next;
  else home();
}

/** «Hoy a las 10:30», «Ayer a las 10:30» o la fecha. */
function when(time: number): string {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days > 1) return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' }).format(time);
  return `${days === 1 ? 'Ayer' : 'Hoy'} a las ${new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' }).format(time)}`;
}

const points = ({ result }: SavedGame): string => (!result ? 'Seguir' : result.winner ? { w: '1-0', b: '0-1' }[result.winner] : '½-½');

/** Muestra en el tablero cómo se mueve y se captura con lo elegido. */
async function demo(): Promise<void> {
  const mine = ++turn;
  const sample = new Game('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5');
  board.face('w');
  board.go(sample.position, null, false);
  await wait(500);
  for (const san of 'Bxf7+ Kxf7 Nxe5+ Nxe5 d4 Bxd4 Qxd4'.split(' ')) {
    if (mine !== turn) return;
    const move = parseSan(sample.position, san);
    sample.play(move);
    await board.play(move, { playable: false });
    await wait(260);
  }
}

const levels = [1, 2, 3, 4, 5] as const satisfies readonly Level[];

/** Guarda los nombres escritos, que si no se perderían al volver a pintar el formulario. */
function keepNames(): void {
  if (settings.mode !== 'duo') return;
  const data = new FormData(find<HTMLFormElement>('new'));
  remember({ white: String(data.get('white')).trim(), black: String(data.get('black')).trim() });
}

function showNew(mode: typeof settings.mode): void {
  remember({ mode });
  show('new');
  renderNew();
}

/** La partida nueva se elige entera aquí, y se recuerda para la próxima. */
function renderNew(): void {
  const radio = (name: string, value: string | number, on: boolean, text: string): string =>
    `<label class="${name}-${value}"><input type="radio" name="${name}" value="${value}" ${on ? 'checked' : ''} />${text}</label>`;
  const player = (color: Color, name: string, value: string): string =>
    `<label class="player-${color}">${shadeHtml('k')}<span>${capital(SIDES[color])}</span><input name="${name}" maxlength="20" autocomplete="off" placeholder="Nombre" value="${escape(value)}" /></label>`;
  const { mode, side, level, rated } = settings;
  drawer(`<form id="new">${mode === 'rival' ? `<fieldset class="levels"><legend class="unseen">Nivel</legend>${levels.map((one) => radio('level', one, one === level, `${shadeHtml(LEVEL_PIECES[one])}<b>${LEVELS[one].name}</b>`)).join('')}</fieldset>
    <p id="foe" aria-live="polite"><b>${LEVELS[level as Level].name}.</b> ${LEVELS[level as Level].description}</p>
    <div class="launch"><div><fieldset class="sides"><legend class="unseen">Tus figuras</legend>${radio('side', 'w', side === 'w', '<span>Blancas</span>')}${radio('side', 'b', side === 'b', '<span>Negras</span>')}${radio('side', 'random', side === 'random', '<span>Al a</span><span>zar</span>')}</fieldset>
    <label class="switch"><input type="checkbox" data-rated ${rated ? 'checked' : ''} /><span>Con valoración<small>Cada jugada tuya recibe su nota al momento</small></span></label></div>`
    : `<div class="players">${player('w', 'white', settings.white)}<button type="button" data-go="swap" aria-label="Cambiar los colores">${iconHtml('swap')}</button>${player('b', 'black', settings.black)}</div>
    <div class="launch">${flipHtml()}`}
    <button class="primary">Jugar</button></div></form>`);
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
    : `<ul class="games">${games.map((one) => `<li class="${outcome(one)}"><button type="button" class="open" data-open="${one.id}">
        <span class="score">${points(one)}</span><span><b>${one.mode === 'duo' ? `${escape(one.names.w)} contra ${escape(one.names.b)}` : `Contra ${LEVELS[one.level!].name}, con ${SIDES[one.color]}`}</b>
        <small>${one.result ? `${capital(describeResult(one.result, one.names).detail)}. ` : ''}${when(one.created)}, ${plural(Math.ceil(one.moves.length / 2), 'jugada', 'jugadas')}</small>
        <small class="line">${opening(one)}</small><small data-book="${one.id}"></small></span></button>
        <button type="button" data-export="${one.id}" aria-label="Exportar en PGN la partida de ${escape(one.names.w)} contra ${escape(one.names.b)}">${iconHtml('save')}</button>
        <button type="button" data-delete="${one.id}" aria-label="Borrar la partida de ${escape(one.names.w)} contra ${escape(one.names.b)}">${iconHtml('trash')}</button></li>`).join('')}</ul>${transfer}`);
  try {
    await loadCatalog();
  } catch {
    return;
  }
  for (const box of find('page').querySelectorAll<HTMLElement>('[data-book]')) {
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
  show('settings');
  drawer(settingsHtml());
  if (!saved) picture();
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

/** Aplica lo elegido en «Personalizar». */
function dress(): void {
  document.body.dataset.board = settings.board;
  Object.assign(board, { move: settings.move, capture: settings.capture });
}

function listen(): void {
  const actions: Record<string, () => void> = {
    rival: () => showNew('rival'), duo: () => showNew('duo'), games: () => void showGames(), drills: () => void drill(), openings: () => void showOpenings(), endings: showEndings, course: () => showCourse(), skip: skipBase, revise, challenges: () => showMap(), progress: () => void showProgress(),
    recall: () => void recall(), learn: learnSheet, settings: showSettings, back,
    resume: () => void openSaved(lobby.open!.id),
    menu: home, restore,
    backup: () => download(`jaque-copia-${today()}.json`, toBackup(listed, study), 'application/json'),
    pgn: () => download(`jaque-partidas-${today()}.pgn`, allToPgn(listed), 'application/x-chess-pgn'),
    undo, hint: () => void help(), resign: () => void giveUp('resign'), draw: () => void giveUp('draw'),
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
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-go],[data-at],[data-open],[data-delete],[data-export],button[data-half],[data-set],[data-act],[data-next],[data-step],[data-line],[data-first],[data-sound],[data-practice],[data-sheet],[data-sheet-line],[data-family],[data-part],[data-learned],[data-tick],[data-pitfall],[data-forget],[data-ending],[data-challenge],[data-square],[data-lesson],[data-study]');
    const chart = (event.target as HTMLElement).closest('#chart');
    if (chart && replay !== null) {
      const { left, width } = chart.getBoundingClientRect();
      stop();
      void seek(Math.round((event.clientX - left) / width * game.moves.length));
    }
    if (!target) return;
    const { go, at, open, delete: gone, export: sent, half: side, set, act, practice, forget, ending, challenge } = target.dataset;
    if (screen === 'openings' && catalog) {
      const top = atIndex() ? body().scrollTop : null;
      if (browse(catalog, target.dataset)) {
        if (top !== null) indexTop = atIndex() ? 0 : top;
        explore();
      }
    }
    if (practice) practiseLine(practice as Color);
    if (ending) practiseEnding(ending);
    if (challenge) tryChallenge(Number(challenge));
    if (target.dataset.study) {
      square = CHAPTERS.indexOf(chapterOf(target.dataset.study)!);
      showCourse();
    }
    if (target.dataset.square) pickSquare(Number(target.dataset.square));
    if (target.dataset.lesson) startLesson(target.dataset.lesson === 'exam' ? 'exam' : Number(target.dataset.lesson));
    if (forget) {
      learn(removeLine(study, forget));
      renderBook();
      find('book').querySelector('details')?.setAttribute('open', '');
    }
    const { tick } = target.dataset;
    if (tick) {
      learn(toggleLearned(study, tick));
      // Solo la lista: el sitio, el tablero y la fila de jugadas se quedan como estaban.
      const [top, along] = [body().scrollTop, find('book').querySelector('.next')?.scrollLeft ?? 0];
      find('book').innerHTML = bookHtml(catalog!, study);
      body().scrollTop = top;
      find('book').querySelector('.next')?.scrollTo(along, 0);
      find('book').querySelector<HTMLElement>(`[data-tick="${tick}"]`)?.focus({ preventScroll: true });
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
    else if (side) openHalf(side as typeof half);
    else if (set) {
      const [part, value] = set.split(':') as ['board' | 'move' | 'capture', string];
      remember({ [part]: value });
      dress();
      for (const one of body().querySelectorAll<HTMLElement>(`[data-set^="${part}:"]`)) one.ariaPressed = String(one.dataset.set === set);
      if (!saved && part !== 'board') void demo();
    }
  });
  // Con el ratón basta señalar una mitad del menú para abrirla.
  let mouse = '';
  document.addEventListener('pointermove', (event) => {
    const spot = `${event.screenX} ${event.screenY}`;
    // Si la mitad se corre bajo un ratón quieto, el navegador también avisa, pero no se ha señalado nada.
    const still = spot === mouse;
    mouse = spot;
    if (screen !== 'menu' || event.pointerType !== 'mouse' || still) return;
    const next = (event.target as Element).closest?.('#white, #black')?.id as typeof half | undefined;
    if (next && next !== half) openHalf(next);
  });
  document.addEventListener('focusin', (event) => {
    if (screen !== 'menu' || !(event.target as Element).matches(':focus-visible')) return;
    const next = (event.target as Element).closest('#white, #black')?.id as typeof half | undefined;
    if (next && next !== half) openHalf(next);
  });
  document.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.matches('[data-flip]')) remember({ flip: target.checked });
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
  // En «Mis partidas», «Progreso», «Finales» y el índice de aperturas, el tablero enseña lo que se señala.
  for (const event of ['pointerover', 'focusin'] as const) document.addEventListener(event, ({ target }) => {
    const pointed = (target as HTMLElement).closest?.<HTMLElement>('#page [data-open], [data-ending], .row[data-family]')?.dataset;
    if (!pointed) return;
    if (pointed.column) find('column').textContent = `${pointed.column}.`;
    if (pointed.ending) paintEnding(pointed.ending);
    const family = pointed.family && catalog?.families.find(({ name }) => name === pointed.family);
    if (family) paint(Game.replay(family.start), 'w', family.name);
    const id = pointed.open;
    if (id && id !== pictured) {
      pictured = id;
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
    if (event.key === 'Escape' && !find('page').hidden) back();
    else if (screen === 'course' && document.activeElement?.matches('[data-square]')) {
      const [column, row] = [square! % 8, Math.floor(square! / 8)];
      const [right, up] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key] ?? [0, 0];
      if (!right && !up) return;
      event.preventDefault();
      pickSquare(Math.min(7, Math.max(0, row + up!)) * 8 + Math.min(7, Math.max(0, column + right!)));
    }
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
  find('pieces').innerHTML = symbols();
  board = new Board(find('board'), (moves, dropped) => void choose(moves, dropped), announce);
  dress();
  listen();
  home();
  find('loading').remove();
  if (import.meta.env.PROD) void navigator.serviceWorker?.register(`${BASE}sw.js`);
} catch (error) {
  find('loading').textContent = `No se puede abrir Jaque: ${error instanceof Error ? error.message : 'error desconocido'}.`;
}
