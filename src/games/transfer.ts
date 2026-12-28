import { isLevel } from '../engine/rival.ts';
import type { Mark, Verdict } from '../review/review.ts';
import { formatPgn } from '../rules/index.ts';
import type { Color } from '../rules/index.ts';
import { openGame } from './record.ts';
import type { Result, SavedGame } from './record.ts';
import { readStudy } from './study.ts';
import type { Study } from './study.ts';

const APP = 'jaque';
const VERSION = 1;

/** Una partida en PGN, el formato de Lichess y Chess.com. */
export function toPgn(one: SavedGame): string {
  const day = new Date(one.created);
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, '0')).join('.');
  const { result } = one;
  return formatPgn(openGame(one), {
    Event: one.mode === 'duo' ? 'Partida entre dos' : 'Partida contra la máquina',
    Site: 'Jaque', Date: date, White: one.names.w, Black: one.names.b,
    Result: !result ? '*' : result.winner === 'w' ? '1-0' : result.winner === 'b' ? '0-1' : '1/2-1/2',
  });
}

/** Todas las partidas en un solo fichero. Las dañadas se saltan. */
export const allToPgn = (games: readonly SavedGame[]): string => games.flatMap((one) => {
  try {
    return [toPgn(one)];
  } catch {
    return [];
  }
}).join('\n');

export const toBackup = (games: readonly SavedGame[], study: Study): string => JSON.stringify({ app: APP, version: VERSION, games, study });

const VERDICTS: readonly Verdict[] = ['excellent', 'good', 'inaccuracy', 'mistake', 'blunder', 'doubtful', 'neutral'];
const REASONS: readonly Result['reason'][] = ['checkmate', 'resignation', 'agreement', 'stalemate', 'insufficient-material', 'threefold-repetition', 'fifty-moves'];
type Loose = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null;
const isColor = (value: unknown): value is Color => value === 'w' || value === 'b';
const isShare = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 100;
const isUci = (value: unknown): value is string => typeof value === 'string' && /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(value);

function readMark(value: unknown): Mark | null {
  if (!isObject(value)) return null;
  const { verdict, comment, chance, loss, best, reply } = value;
  if (!VERDICTS.includes(verdict as Verdict) || typeof comment !== 'string' || !isShare(chance) || !isShare(loss)) return null;
  return { verdict: verdict as Verdict, comment, chance, loss, ...(isUci(best) && { best }), ...(isUci(reply) && { reply }) };
}

/** Copia solo lo conocido y comprueba que la partida se puede repetir: el fichero puede venir de cualquier sitio. */
function readGame(value: unknown): SavedGame | null {
  if (!isObject(value)) return null;
  const { id, created, mode, color, level, names, startFen, moves, times, result, rated, marks, solved } = value;
  if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || typeof created !== 'number' || !Number.isFinite(created)) return null;
  if ((mode !== 'duo' && mode !== 'rival') || !isColor(color) || (mode === 'rival' ? !isLevel(level) : level !== null)) return null;
  if (!isObject(names) || typeof names['w'] !== 'string' || typeof names['b'] !== 'string') return null;
  if (typeof startFen !== 'string' || !Array.isArray(moves) || !moves.every((move) => typeof move === 'string')) return null;
  let end: Result | null = null;
  if (result !== null) {
    if (!isObject(result) || !(result['winner'] === null || isColor(result['winner'])) || !REASONS.includes(result['reason'] as Result['reason'])) return null;
    end = { winner: result['winner'], reason: result['reason'] as Result['reason'] };
  }
  const isPly = (ply: unknown): ply is number => Number.isInteger(ply) && (ply as number) >= 0 && (ply as number) < moves.length;
  const game: SavedGame = {
    id, created, mode, color, level: isLevel(level) ? level : null, names: { w: names['w'].slice(0, 40), b: names['b'].slice(0, 40) }, startFen, moves,
    times: Array.isArray(times) ? times.filter((time) => typeof time === 'number').slice(0, moves.length) : [],
    result: end,
    ...(rated === true && { rated }),
    ...(Array.isArray(marks) && { marks: moves.map((_, ply) => readMark(marks[ply])) }),
    ...(Array.isArray(solved) && { solved: solved.filter(isPly) }),
  };
  try {
    openGame(game);
  } catch {
    return null;
  }
  return game;
}

/** Lee una copia. Lanza un error si no lo es; las partidas dañadas se cuentan aparte. */
export function readBackup(text: string): { readonly games: readonly SavedGame[]; readonly study: Study; readonly damaged: number } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  if (!isObject(data) || data['app'] !== APP || !Array.isArray(data['games'])) throw new Error('Ese archivo no es una copia de Jaque');
  if (data['version'] !== VERSION) throw new Error('Esa copia es de otra versión de Jaque');
  const games = data['games'].map(readGame);
  const good = games.filter((one) => one !== null);
  return { games: good, study: readStudy(data['study']), damaged: games.length - good.length };
}

const marked = ({ marks }: SavedGame): number => marks?.filter(Boolean).length ?? 0;

/** Junta las dos versiones de una partida: manda la que llegó más lejos, y no se pierde lo repasado. */
function join(mine: SavedGame, theirs: SavedGame): SavedGame {
  const reach = (one: SavedGame): number => (one.result ? 10_000 : 0) + one.moves.length;
  const [far, near] = reach(theirs) > reach(mine) ? [theirs, mine] : [mine, theirs];
  // Las valoraciones de la otra solo sirven si las jugadas son las mismas.
  if (far.moves.join(' ') !== near.moves.join(' ')) return far;
  const solved = [...new Set([...far.solved ?? [], ...near.solved ?? []])].sort((a, b) => a - b);
  const marks = marked(near) > marked(far) ? near.marks : far.marks;
  return { ...far, ...(marks && { marks }), ...(solved.length > 0 && { solved }) };
}

/** Las partidas que hay que guardar para juntar las dos listas. Importar dos veces lo mismo no cambia nada. */
export function merge(mine: readonly SavedGame[], theirs: readonly SavedGame[]): { readonly changed: readonly SavedGame[]; readonly added: number } {
  const known = new Map(mine.map((one) => [one.id, one]));
  const changed = new Map<string, SavedGame>();
  let added = 0;
  for (const one of theirs) {
    const old = changed.get(one.id) ?? known.get(one.id);
    if (!old) added++;
    const next = old ? join(old, one) : one;
    if (!old || JSON.stringify(next) !== JSON.stringify(old)) changed.set(one.id, next);
  }
  return { changed: [...changed.values()], added };
}
