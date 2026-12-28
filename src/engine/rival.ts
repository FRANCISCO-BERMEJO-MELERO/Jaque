import type { Line, Request, Score, Stockfish } from './stockfish.ts';

export type Level = 1 | 2 | 3 | 4 | 5;

interface Strength {
  readonly name: string;
  readonly description: string;
  readonly depth: number;
  /** Cuánto se dispersa la elección, en centésimas de peón. Con 0 juega siempre lo mejor. */
  readonly temperature: number;
  /** Lo máximo que se permite perder en una jugada, en centésimas de peón. */
  readonly maxLoss: number;
}

export const LEVELS: Readonly<Record<Level, Strength>> = {
  1: { name: 'Principiante', description: 'Se deja piezas a menudo', depth: 1, temperature: 220, maxLoss: 900 },
  2: { name: 'Aficionado', description: 'Se le escapan amenazas', depth: 1, temperature: 125, maxLoss: 900 },
  3: { name: 'Club', description: 'Falla de vez en cuando', depth: 1, temperature: 80, maxLoss: 500 },
  4: { name: 'Fuerte', description: 'Comete pocos errores', depth: 2, temperature: 60, maxLoss: 400 },
  5: { name: 'Máximo', description: 'Casi imposible de ganar', depth: 14, temperature: 0, maxLoss: 0 },
};

export const isLevel = (value: unknown): value is Level =>
  typeof value === 'number' && value in LEVELS;

/** Medias jugadas del principio en las que hasta los niveles altos varían. */
const OPENING_PLIES = 8;
const OPENING_VARIETY = { temperature: 12, maxLoss: 30 };

const MATE = 10_000;

/** Pasa cualquier valoración a centésimas de peón; un mate cercano vale más que uno lejano. */
export function toCentipawns(score: Score): number {
  if (score.kind === 'centipawns') return score.value;
  return score.value > 0 ? MATE - score.value : -MATE - score.value;
}

/** Elige una jugada: cuanto más pierde respecto a la mejor, menos probable es. */
export function chooseMove(
  lines: readonly Line[],
  { temperature, maxLoss }: Pick<Strength, 'temperature' | 'maxLoss'>,
  random: () => number,
): string {
  const [best] = lines;
  const bestMove = best?.moves[0];
  if (!best || !bestMove) throw new Error('El motor no ha propuesto ninguna jugada');
  if (temperature === 0) return bestMove;

  const top = toCentipawns(best.score);
  const options = lines.flatMap(({ score, moves: [move] }) => {
    const loss = Math.max(0, top - toCentipawns(score));
    return move && loss <= maxLoss ? [{ move, weight: Math.exp(-loss / temperature) }] : [];
  });
  let ticket = random() * options.reduce((total, option) => total + option.weight, 0);
  for (const { move, weight } of options) {
    ticket -= weight;
    if (ticket < 0) return move;
  }
  return bestMove;
}

export type Position = Pick<Request, 'startFen' | 'moves'>;

const ALL_MOVES = 256;

/** La respuesta del rival, en notación UCI. */
export async function rivalMove(
  engine: Stockfish,
  level: Level,
  position: Position,
  signal?: AbortSignal,
  random: () => number = Math.random,
): Promise<string> {
  const strength = LEVELS[level];
  const varied = position.moves.length < OPENING_PLIES && strength.temperature < OPENING_VARIETY.temperature;
  const lines = await engine.analyse(
    {
      ...position,
      limit: { depth: varied ? Math.min(strength.depth, 10) : strength.depth },
      lines: strength.temperature === 0 && !varied ? 1 : ALL_MOVES,
    },
    signal,
  );

  // Del nivel 2 en adelante nadie deja pasar un mate en una.
  const [best] = lines;
  const matesNow = best?.score.kind === 'mate' && best.score.value === 1;
  if (matesNow && level >= 2) return chooseMove(lines, LEVELS[5], random);
  return chooseMove(lines, varied ? OPENING_VARIETY : strength, random);
}

/** La mejor jugada para quien tiene el turno, sin rebajar la fuerza. */
export async function hint(engine: Stockfish, position: Position, signal?: AbortSignal): Promise<string> {
  const lines = await engine.analyse({ ...position, limit: { milliseconds: 600 }, lines: 1 }, signal);
  return chooseMove(lines, LEVELS[5], Math.random);
}
