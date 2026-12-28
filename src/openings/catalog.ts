import { Game, applyMove, legalMoves, parseSan, positionKey, toSan } from '../rules/index.ts';
import type { Color, Move, Position } from '../rules/index.ts';
import { translate } from './names.ts';

/** Una línea del catálogo. */
export interface Opening {
  readonly eco: string;
  readonly name: string;
  /** El nombre original, en inglés: también sirve para buscar. */
  readonly original: string;
  /** Jugadas en notación inglesa. */
  readonly moves: readonly string[];
  /** Probabilidad de que ganen las blancas, de 0 a 100, según Stockfish. */
  readonly chance: number;
}

/** Con menos probabilidad que esta, equivalente a un peón de desventaja, la línea es dudosa. */
const POOR = 41;
/** A quién le va mal en la línea, o null si es jugable para los dos. */
export const doubtfulFor = ({ chance }: Opening): Color | null => (chance < POOR ? 'w' : chance > 100 - POOR ? 'b' : null);

export interface Continuation {
  readonly move: Move;
  readonly san: string;
  /** Falta si la posición es un paso intermedio sin nombre propio. */
  readonly opening?: Opening;
  /** La línea más corta que sigue por ahí. */
  readonly towards: Opening;
  /** Cuántas líneas pasan por ahí: da idea de lo estudiada que está. */
  readonly lines: number;
}

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** El catálogo de aperturas. Se reconoce la posición, no el orden de las jugadas. */
export class Catalog {
  readonly openings: readonly Opening[];
  readonly #named = new Map<string, Opening>();
  /** Todas las posiciones por las que pasa alguna línea, con la más corta de ellas y en qué jugada está. */
  readonly #paths = new Map<string, { opening: Opening; ply: number; lines: number }>();

  constructor(text: string) {
    this.openings = text.split('\n').map((row) => {
      const [eco = '', original = '', moves = '', chance = '50'] = row.split('\t');
      return { eco, original, name: translate(original), moves: moves.split(' '), chance: Number(chance) };
    });
    // Muchas líneas comparten el principio: cada posición se calcula una vez.
    const seen = new Map<string, { position: Position; key: string }>();
    const start = new Game().position;
    for (const opening of [...this.openings].sort((a, b) => a.moves.length - b.moves.length)) {
      let [position, key, path] = [start, positionKey(start), ''];
      if (!this.#paths.has(key)) this.#paths.set(key, { opening, ply: 0, lines: 0 });
      opening.moves.forEach((san, i) => {
        path += ` ${san}`;
        let next = seen.get(path);
        if (!next) {
          const after = applyMove(position, parseSan(position, san));
          next = { position: after, key: positionKey(after) };
          seen.set(path, next);
        }
        ({ position, key } = next);
        const known = this.#paths.get(key);
        // Mejor una línea que siga más allá de esta posición que una que acabe en ella.
        if (!known) this.#paths.set(key, { opening, ply: i + 1, lines: 1 });
        else {
          known.lines++;
          if (known.ply === known.opening.moves.length && i + 1 < opening.moves.length) Object.assign(known, { opening, ply: i + 1 });
        }
      });
      if (!this.#named.has(key)) this.#named.set(key, opening);
    }
  }

  at(position: Position): Opening | undefined {
    return this.#named.get(positionKey(position));
  }

  has(position: Position): boolean {
    return this.#paths.has(positionKey(position));
  }

  /** La línea más corta que pasa por aquí. */
  towards(position: Position): Opening | undefined {
    return this.#paths.get(positionKey(position))?.opening;
  }

  /** Cómo sigue la línea más corta que pasa por aquí; vacío si ninguna va más allá. */
  rest(position: Position): readonly string[] {
    const path = this.#paths.get(positionKey(position));
    return path ? path.opening.moves.slice(path.ply) : [];
  }

  /** La apertura reconocida hasta cada posición y cuántas medias jugadas se siguió el catálogo. */
  recognise(positions: readonly Position[]): { readonly openings: readonly (Opening | undefined)[]; readonly plies: number } {
    const openings: (Opening | undefined)[] = [];
    let opening: Opening | undefined;
    let plies = 0;
    for (const [ply, position] of positions.entries()) {
      if (this.has(position)) {
        plies = ply;
        opening = this.at(position) ?? opening;
      }
      openings.push(opening);
    }
    return { openings, plies };
  }

  continuations(position: Position): Continuation[] {
    return legalMoves(position).flatMap((move) => {
      const path = this.#paths.get(positionKey(applyMove(position, move)));
      if (!path) return [];
      const opening = this.at(applyMove(position, move));
      return [{ move, san: toSan(position, move, 'es'), towards: path.opening, lines: path.lines, ...(opening && { opening }) }];
    }).sort((a, b) => b.lines - a.lines);
  }

  /** Busca por nombre en los dos idiomas, por código ECO o por jugadas («e4 c5»). */
  search(query: string, { first = '', sound = false }: { readonly first?: string; readonly sound?: boolean } = {}): Opening[] {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return this.openings.filter((opening) => {
      if (first && (first === 'other' ? ['e4', 'd4'].includes(opening.moves[0]!) : opening.moves[0] !== first)) return false;
      if (sound && doubtfulFor(opening)) return false;
      const text = plain(`${opening.eco} ${opening.name} ${opening.original}`);
      return words.every((word) => text.includes(word)) || plain(opening.moves.join(' ')).startsWith(words.join(' '));
    }).sort((a, b) => a.moves.length - b.moves.length);
  }
}
