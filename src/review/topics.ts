import type { SavedGame } from '../games/record.ts';

/**
 * Qué capítulo del curso trata de cada error. Se lee del comentario, que es lo que se guarda con la partida:
 * así vale también para las que ya estaban valoradas. Si cambia una frase de `whyBad`, la prueba avisa.
 */
const TOPICS: readonly (readonly [phrase: RegExp, chapter: string])[] = [
  [/^Permite mate/, 'parar'],
  [/^Había mate en 1 /, 'mate-dama'],
  [/^Había mate/, 'mate-sacrificio'],
  [/ataque doble/, 'doble'],
  [/clavad[oa] contra/, 'clavada'],
  [/^El rey queda expuesto/, 'cuidar'],
  [/sin defensa|no tenía defensa|gana(ba)? material/, 'sueltas'],
];
export const topicOf = (comment: string): string | undefined => TOPICS.find(([phrase]) => phrase.test(comment))?.[1];

/** Cuántos errores propios hay de cada capítulo. Entre dos no se sabe de quién son. */
export function faultsOf(games: readonly SavedGame[]): Record<string, number> {
  const faults: Record<string, number> = {};
  for (const { mode, color, marks, startFen } of games) {
    if (mode !== 'rival') continue;
    const first = startFen.split(' ')[1];
    marks?.forEach((mark, ply) => {
      const mine = (ply % 2 === 0) === (color === first);
      const topic = mark && mine && (mark.verdict === 'mistake' || mark.verdict === 'blunder') ? topicOf(mark.comment) : undefined;
      if (topic) faults[topic] = (faults[topic] ?? 0) + 1;
    });
  }
  return faults;
}
