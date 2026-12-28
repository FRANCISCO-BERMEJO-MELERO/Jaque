import { doubtfulFor } from '../openings/catalog.ts';
import type { Catalog, Opening } from '../openings/catalog.ts';
import { Game } from '../rules/index.ts';

/** Lo que se está mirando en «Aperturas». */
export const view = { game: new Game(), query: '', first: '', sound: false };

const LIMIT = 60;
const numbered = (sans: readonly string[]): string => sans.map((text, i) => (i % 2 ? text : `${i / 2 + 1}. ${text}`)).join(' ');
const doubt = (opening: Opening | undefined): string => {
  const side = opening && doubtfulFor(opening);
  return side ? `<i class="doubt">Dudosa para las ${side === 'w' ? 'blancas' : 'negras'}</i>` : '';
};

/** El marco: el buscador no se vuelve a pintar mientras se escribe. */
export const frameHtml = (): string => `<input id="search" type="search" autocomplete="off" placeholder="Busca: siciliana, Najdorf, B90, e4 c5…" aria-label="Buscar aperturas" value="${view.query.replace(/["&<]/g, '')}" />
  <div id="book"></div>`;

export const bookHtml = (catalog: Catalog): string => (view.query.trim() ? resultsHtml(catalog) : placeHtml(catalog));

function resultsHtml(catalog: Catalog): string {
  const found = catalog.search(view.query, view);
  const filter = (value: string, text: string): string => `<button type="button" data-first="${value}" aria-pressed="${view.first === value}">${text}</button>`;
  return `<div class="filters">${filter('', 'Todas')}${filter('e4', '1. e4')}${filter('d4', '1. d4')}${filter('other', 'Otras')}<button type="button" data-sound aria-pressed="${view.sound}">Sin dudosas</button></div>
    <p>${found.length === 0 ? 'No hay ninguna con ese nombre.' : `${found.length} ${found.length === 1 ? 'línea' : 'líneas'}${found.length > LIMIT ? `. Se enseñan las ${LIMIT} más cortas` : ''}.`}</p>
    <div class="list">${found.slice(0, LIMIT).map((opening) => `<button type="button" class="choice" data-line="${catalog.openings.indexOf(opening)}"><b>${opening.name}</b><small>${opening.eco}. ${numbered(Game.replay(opening.moves).notation('es'))}</small>${doubt(opening)}</button>`).join('')}</div>`;
}

function placeHtml(catalog: Catalog): string {
  const { game } = view;
  const { openings } = catalog.recognise(game.positions);
  const here = catalog.at(game.position);
  const name = openings.at(-1)?.name;
  const steps = game.notation('es').map((text, i) => `${i % 2 ? '' : `<span>${i / 2 + 1}.</span>`}<button type="button" data-step="${i + 1}" ${i + 1 === game.moves.length ? 'aria-current="true"' : ''}>${text}</button>`).join('');
  const next = catalog.continuations(game.position);
  return `<h3>${name ?? 'Posición inicial'}</h3>${here ? `<p>${here.eco}. ${here.original}</p>${doubt(here)}` : ''}
    ${game.moves.length > 0 ? `<div class="steps"><button type="button" data-step="0">Inicio</button>${steps}</div>
    <div class="practice"><button type="button" data-practice="w">Practicar con blancas</button><button type="button" data-practice="b">Practicar con negras</button></div>` : ''}
    <h3>${next.length > 0 ? 'Cómo puede seguir' : 'Aquí acaba el catálogo'}</h3>
    <div class="list next">${next.map(({ move, san, opening, towards }) => `<button type="button" class="choice" data-next="${move.from} ${move.to} ${move.promotion ?? ''}"><b>${san}</b><small>${opening ? opening.name : `Hacia ${towards.name}`}</small>${doubt(opening)}</button>`).join('')}</div>`;
}
