import { Game, positionKey } from '../rules/index.ts';
import { ARENAS } from '../scene/arenas.ts';
import type { Arena, ArenaName } from '../scene/arenas.ts';

export const SCENES: Readonly<Record<ArenaName, Arena>> = ARENAS;
export const SCENE_NAMES = Object.keys(ARENAS) as ArenaName[];

const byKey = new Map(SCENE_NAMES.flatMap((name) => {
  const { opening } = SCENES[name];
  return opening ? [[positionKey(Game.replay(opening.line.split(' ')).position), name] as const] : [];
}));

/** El escenario de la última apertura reconocida, aunque se llegue con otro orden de jugadas. */
export const openingScene = (game: Game): ArenaName | undefined =>
  game.positions.map((position) => byKey.get(positionKey(position))).findLast(Boolean);
