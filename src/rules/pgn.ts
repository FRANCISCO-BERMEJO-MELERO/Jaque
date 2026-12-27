import { START_FEN, formatFen } from './fen.ts';
import { Game } from './game.ts';

export type PgnTags = Readonly<Record<string, string>>;

export interface PgnGame {
  readonly tags: PgnTags;
  readonly game: Game;
}

/** Las siete etiquetas obligatorias, en su orden, con el valor que indica «desconocido». */
const REQUIRED_TAGS: PgnTags = {
  Event: '?', Site: '?', Date: '????.??.??', Round: '?', White: '?', Black: '?', Result: '*',
};

const RESULT = /^(1-0|0-1|1\/2-1\/2|\*)$/;

function resultOf(game: Game): string {
  const { status } = game;
  if (status.kind === 'checkmate') return status.winner === 'w' ? '1-0' : '0-1';
  return status.kind === 'draw' ? '1/2-1/2' : '*';
}

/**
 * Escribe la partida en PGN. El resultado sale de la posición final; si acabó por
 * abandono o tiempo, hay que indicarlo en la etiqueta `Result`.
 */
export function formatPgn(game: Game, tags: PgnTags = {}): string {
  const result = tags['Result'] ?? resultOf(game);
  if (!RESULT.test(result)) throw new Error(`Resultado no válido: «${result}»`);

  const { FEN: _fen, SetUp: _setUp, ...ownTags } = tags;
  const allTags: Record<string, string> = { ...REQUIRED_TAGS, ...ownTags, Result: result };
  const start = game.positions[0]!;
  const startFen = formatFen(start);
  if (startFen !== START_FEN) Object.assign(allTags, { SetUp: '1', FEN: startFen });

  const words: string[] = [];
  game.notation().forEach((san, index) => {
    const { turn, fullmoveNumber } = game.positions[index]!;
    if (turn === 'w') words.push(`${fullmoveNumber}.`);
    else if (index === 0) words.push(`${fullmoveNumber}...`);
    words.push(san);
  });
  words.push(result);

  const header = Object.entries(allTags).map(([name, value]) => {
    if (!/^\w+$/.test(name)) throw new Error(`Etiqueta no válida: «${name}»`);
    return `[${name} "${value.replace(/\s+/g, ' ').replace(/[\\"]/g, '\\$&')}"]`;
  });
  return `${header.join('\n')}\n\n${wrap(words)}\n`;
}

/** Reparte las palabras en líneas de menos de 80 caracteres, como pide el estándar. */
function wrap(words: readonly string[]): string {
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line && line.length + 1 + word.length > 79) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  return [...lines, line].join('\n');
}

const TOKEN = /\s+|\[\s*(\w+)\s+"((?:\\.|[^"\\])*)"\s*\]|\{[^}]*\}|;[^\n]*|\$\d+|([()])|\d+\.+|([^\s[\]{}();$]+)/y;

/** Lee una sola partida en PGN. Pasa por alto comentarios y variantes. */
export function parsePgn(pgn: string): PgnGame {
  const text = pgn.replace(/^\uFEFF/, '').replace(/^%.*$/gm, '');
  const tags: Record<string, string> = {};
  const sans: string[] = [];
  let depth = 0;
  let finished = false;

  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const match = TOKEN.exec(text);
    if (!match) throw new Error(`PGN no válido cerca de «${text.slice(at, at + 20)}»`);
    const [, tag, value = '', parenthesis, word] = match;

    if (tag !== undefined || word !== undefined) {
      if (finished) throw new Error('El PGN contiene más de una partida');
    }
    if (tag !== undefined) tags[tag] = value.replace(/\\(.)/g, '$1');
    else if (parenthesis === '(') depth++;
    else if (parenthesis === ')') depth--;
    else if (word !== undefined && depth === 0) {
      if (RESULT.test(word)) finished = true;
      else if (!/^[!?]+$/.test(word)) sans.push(word);
    }
    if (depth < 0) throw new Error('PGN no válido: hay un paréntesis de más');
  }
  if (depth > 0) throw new Error('PGN no válido: falta cerrar un paréntesis');

  return { tags, game: Game.replay(sans, tags['FEN'] ?? START_FEN) };
}
