import { applyMove, parseFen, parseUci } from '../rules/index.ts';
import { OwnEngine, nameOf, scoreText } from './own.ts';

/** Lo más que piensa si solo se le dice hasta qué profundidad: no llega tan hondo como Stockfish. */
const PATIENCE = 2_500;

/**
 * El motor propio, con las órdenes de UCI que usa la aplicación. Entre vuelta y vuelta deja un hueco para
 * atender «stop»: sin él, una búsqueda cancelada seguiría hasta el final.
 */
export function speak(answer: (text: string) => void, pause: () => Promise<void> = () => new Promise((done) => setTimeout(done))): (command: string) => void {
  const engine = new OwnEngine();
  let lines = 1;
  let stopped = false;

  async function go(depth: number, milliseconds: number): Promise<void> {
    stopped = false;
    let best = '0000';
    for (const found of engine.think(depth, milliseconds, lines)) {
      found.forEach(({ depth: reached, score, line }, i) => answer(`info depth ${reached} multipv ${i + 1} score ${scoreText(score)} pv ${line.map(nameOf).join(' ')}`));
      best = nameOf(found[0]!.line[0]!);
      await pause();
      if (stopped) break;
    }
    answer(`bestmove ${best}`);
  }

  return (command) => {
    const [order, ...words] = command.split(' ');
    const after = (word: string): number => Number(words[words.indexOf(word) + 1]);
    if (order === 'uci') answer('uciok');
    if (order === 'isready') answer('readyok');
    if (order === 'stop') stopped = true;
    if (order === 'setoption' && words[1] === 'MultiPV') lines = after('value');
    if (order === 'position') {
      const at = words.indexOf('moves');
      let position = parseFen(words.slice(1, at < 0 ? undefined : at).join(' '));
      const moves = at < 0 ? [] : words.slice(at + 1);
      const positions = [position, ...moves.map((uci) => (position = applyMove(position, parseUci(position, uci))))];
      // Se carga desde la última captura o avance de peón: antes de ella no puede haber repeticiones.
      const from = Math.max(0, moves.length - position.halfmoveClock);
      engine.load(positions[from]!);
      for (const uci of moves.slice(from)) engine.play(engine.legal().find((move) => nameOf(move) === uci)!);
    }
    if (order === 'go') void go(words.includes('depth') ? after('depth') : 99, words.includes('movetime') ? after('movetime') : PATIENCE);
  };
}
