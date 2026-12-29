import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Stockfish } from '../src/engine/stockfish.ts';
import { Catalog, parts, doubtfulFor } from '../src/openings/catalog.ts';
import lines from '../src/openings/lines.ts';
import { translate } from '../src/openings/names.ts';
import { Game, START_FEN, parseSan, positionKey } from '../src/rules/index.ts';
import type { Color } from '../src/rules/index.ts';
import type { Table } from '../src/ui/lessons.ts';
import { PracticeLesson } from '../src/ui/practice.ts';

const catalog = new Catalog(lines);
const at = (sans: string): Game => Game.replay(sans.split(' '));

test('se reconocen las 3865 líneas por su posición', () => {
  assert.equal(catalog.openings.length, 3865);
  for (const { moves, name } of catalog.openings) {
    const { position } = Game.replay(moves);
    const found = catalog.at(position);
    // Alguna posición tiene dos nombres; basta con que se reconozca la misma posición.
    assert.ok(found && positionKey(Game.replay(found.moves).position) === positionKey(position), name);
  }
});

test('una apertura se reconoce con otro orden de jugadas, y se sabe dónde se deja', () => {
  const direct = catalog.at(at('d4 d5 c4 e6 Nc3 Nf6').position);
  assert.ok(direct);
  assert.equal(catalog.at(at('c4 Nf6 Nc3 e6 d4 d5').position), direct);
  const { openings, plies } = catalog.recognise(at('e4 c5 Nf3 d6 a4 h5').positions);
  assert.match(openings.at(-1)!.name, /^Defensa siciliana/);
  assert.equal(plies, 4);
});

test('las continuaciones llevan a posiciones del catálogo', () => {
  const next = catalog.continuations(at('e4 e5').position);
  assert.ok(next.some(({ san, opening }) => san === 'Cf3' && opening?.original === "King's Knight Opening"));
  assert.ok(next.every(({ towards }) => towards.moves.length > 0));
  assert.equal(next[0]!.san, 'Cf3');
  assert.deepEqual(catalog.continuations(at('a3 a6 a4 a5 h3 h6').position), []);
});

test('se busca en los dos idiomas, sin tildes, por código y por jugadas', () => {
  const has = (query: string, original: string): boolean => catalog.search(query).some((one) => one.original === original);
  assert.ok(has('siciliana najdorf', 'Sicilian Defense: Najdorf Variation'));
  assert.ok(has('sicilian najdorf', 'Sicilian Defense: Najdorf Variation'));
  assert.ok(has('grunfeld', 'Grünfeld Defense'));
  assert.ok(has('B20', 'Sicilian Defense'));
  assert.ok(has('e4 c5', 'Sicilian Defense'));
  assert.ok(catalog.search('gambito', { sound: true }).every((one) => doubtfulFor(one) === null));
  assert.ok(catalog.search('gambito', { first: 'd4' }).every((one) => one.moves[0] === 'd4'));
});

test('el índice de familias contiene las 3865 líneas, cada una una vez', () => {
  const { families } = catalog;
  assert.equal(new Set(families.flatMap(({ lines }) => lines)).size, 3865);
  assert.equal(families.reduce((total, { lines }) => total + lines.length, 0), 3865);
  assert.equal(families[0]!.name, 'Defensa siciliana');
  const start = (name: string): string => families.find((one) => one.name === name)!.start.join(' ');
  assert.equal(start('Gambito de rey'), 'e4 e5 f4');
  // Ninguna línea se llama «Ataque Torre» a secas.
  assert.equal(start('Ataque Torre'), 'd4 Nf6 Nf3 e6 Bg5');
  assert.deepEqual(parts('Gambito de rey aceptado: defensa Fischer, línea X'), { family: 'Gambito de rey', variant: 'aceptado', rest: 'defensa Fischer, línea X' });
});

test('los nombres se traducen', () => {
  assert.equal(translate('Ruy Lopez'), 'Apertura española');
  assert.equal(translate("Queen's Gambit Declined: Exchange Variation"), 'Gambito de dama rehusado: variante del cambio');
  assert.equal(translate('Sicilian Defense: Najdorf Variation, English Attack'), 'Defensa siciliana: variante Najdorf, ataque inglés');
  assert.equal(translate("King's Indian Attack, with Bf5"), 'Ataque indio de rey, con Af5');
  const english = catalog.openings.filter(({ name }) => /\b(Defense|Opening|Game|Accepted|Declined)\b/.test(name.split(':')[0]!));
  assert.deepEqual(english.map(({ name }) => name), []);
});

/** Un tablero sin pantalla. `loss` es lo que empeora la posición cualquier jugada, en centésimas de peón. */
function practice(line: string, color: Color, guided: boolean, loss = 0): { lesson: PracticeLesson; game: Game; play: (san: string) => Promise<void> } {
  const game = new Game();
  const engine = {
    analyse: ({ moves }: Request) => Promise.resolve([{ score: { kind: 'centipawns', value: moves.length % 2 === (color === 'w' ? 1 : 0) ? loss : 0 }, moves: [moves.length % 2 ? 'g8f6' : 'g1f3'] }]),
  } as unknown as Stockfish;
  const table: Table = {
    engine, game, startFen: START_FEN, signal: new AbortController().signal, draw: () => {},
    play: async (move) => game.play(move),
    back: (count) => { for (let i = 0; i < count; i++) game.undo(); },
  };
  const lesson = new PracticeLesson({ catalog, line: line.split(' '), color, guided, sayMark: ({ verdict }) => verdict, onContinue: () => {}, onLeave: () => {} });
  void lesson.start(table);
  return { lesson, game, play: async (san) => {
    const move = parseSan(game.position, san);
    game.play(move);
    await lesson.moved(move);
  } };
}
const settled = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

test('practicar una línea entera, con flecha y de memoria', async () => {
  const { lesson, game, play } = practice('e4 e5 Nf3 Nc6 Bb5', 'b', true);
  await settled();
  assert.deepEqual(game.notation(), ['e4']);
  assert.equal(lesson.arrow.length, 2);
  await play('e5');
  await play('Nc6');
  assert.match(lesson.html, /Línea completa/);
  assert.equal(game.moves.length, 5);
  await lesson.act('memory');
  assert.deepEqual(game.notation(), ['e4']);
  assert.equal(lesson.arrow.length, 0);
});

test('salirse de la línea no es equivocarse', async () => {
  // Otra apertura: se puede seguir por ella o volver.
  const other = practice('e4 e5 Nf3 Nc6', 'w', false);
  await other.play('d4');
  assert.match(other.lesson.html, /Eso es otra apertura/);
  await other.lesson.act('undo');
  assert.equal(other.game.moves.length, 0);
  await other.play('d4');
  await other.lesson.act('follow');
  assert.ok(other.game.moves.length >= 1 && other.game.notation()[0] === 'd4');

  // Fuera del catálogo, pero buena.
  const fine = practice('e4 e5 Nf3 Nc6', 'w', false);
  await fine.play('e4');
  await fine.play('Na3');
  assert.match(fine.lesson.html, /Es jugable/);

  // Fuera del catálogo y mala: se ve la respuesta y se vuelve a la línea.
  const bad = practice('e4 e5 Nf3 Nc6', 'w', false, 900);
  await bad.play('e4');
  await bad.play('Ba6');
  assert.equal(bad.lesson.html, 'blunder');
  assert.equal(bad.game.moves.length, 4);
  await bad.lesson.act('undo');
  assert.deepEqual(bad.game.notation(), ['e4', 'e5']);
  assert.equal(bad.lesson.ready, true);
});
