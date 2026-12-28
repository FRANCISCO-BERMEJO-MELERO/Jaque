import { openGame } from '../games/record.ts';
import type { SavedGame } from '../games/record.ts';
import { formatFen, positionKey } from '../rules/index.ts';
import type { Color } from '../rules/index.ts';

/** Una posición en la que quien juega falló. */
export interface Drill {
  readonly id: string;
  /** Qué jugada de la partida fue, contando desde 0. */
  readonly ply: number;
  readonly fen: string;
  readonly color: Color;
  readonly best: string;
  readonly solved: boolean;
}

/**
 * Los ejercicios que salen de las partidas ya valoradas: primero los pendientes. Entre dos no se sabe
 * cuál de los dos es quien usa la aplicación, así que esas partidas no cuentan.
 */
export function drillsOf(games: readonly SavedGame[]): Drill[] {
  const drills = new Map<string, Drill>();
  for (const one of games) {
    if (one.mode !== 'rival' || !one.marks?.some(Boolean)) continue;
    let positions;
    try {
      ({ positions } = openGame(one));
    } catch {
      // De una partida dañada no se saca nada.
      continue;
    }
    one.marks.forEach((mark, ply) => {
      const position = positions[ply];
      if (!mark?.best || !position || position.turn !== one.color) return;
      if (mark.verdict !== 'mistake' && mark.verdict !== 'blunder') return;
      const key = positionKey(position);
      const solved = one.solved?.includes(ply) ?? false;
      const known = drills.get(key);
      // El mismo fallo en dos partidas es un solo ejercicio.
      if (known) drills.set(key, { ...known, solved: known.solved || solved });
      else drills.set(key, { id: one.id, ply, fen: formatFen(position), color: one.color, best: mark.best, solved });
    });
  }
  return [...drills.values()].sort((a, b) => Number(a.solved) - Number(b.solved));
}
