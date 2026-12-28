import { DELAYS, dayOf, dueLines, lineKey } from '../games/study.ts';
import type { Study, StudyLine } from '../games/study.ts';
import { doubtfulFor } from '../openings/catalog.ts';
import type { Catalog, Opening } from '../openings/catalog.ts';
import { SHEETS } from '../openings/sheets.ts';
import type { Pitfall, Sheet } from '../openings/sheets.ts';
import { Game, toSan } from '../rules/index.ts';
import type { Color, Promotion } from '../rules/index.ts';
import { iconHtml } from './pieces.ts';

interface View {
  /** La línea entera, en notación inglesa, y hasta dónde se ve. */
  line: readonly string[];
  ply: number;
  query: string;
  first: string;
  sound: boolean;
  /** La ficha de la que se viene. */
  sheet: Sheet | null;
  /** Si se está leyendo la ficha y no una de sus líneas. */
  reading: boolean;
  pitfall: Pitfall | null;
}
/** Lo que se está mirando en «Aperturas». */
export const view: View = { line: [], ply: 0, query: '', first: '', sound: false, sheet: null, reading: false, pitfall: null };
export const viewed = (): Game => Game.replay(view.line.slice(0, view.ply));

const LIMIT = 60;
const SIDES: Readonly<Record<Color, string>> = { w: 'blancas', b: 'negras' };
const numbered = (sans: readonly string[]): string => sans.map((text, i) => (i % 2 ? text : `${i / 2 + 1}. ${text}`)).join(' ');
const spanish = (moves: readonly string[]): string => numbered(Game.replay(moves).notation('es'));
const doubt = (opening: Opening | undefined): string => {
  const side = opening && doubtfulFor(opening);
  return side ? `<i class="doubt">Dudosa para las ${SIDES[side]}</i>` : '';
};
const choice = (attribute: string, title: string, detail: string, extra = ''): string =>
  `<button type="button" class="choice" ${attribute}><b>${title}</b><small>${detail}</small>${extra}</button>`;

/** El nombre de una línea del repaso: el de su ficha o el del catálogo. */
export function lineName(catalog: Catalog, { moves }: Pick<StudyLine, 'moves'>): string {
  const text = moves.join(' ');
  for (const { title, lines } of SHEETS) {
    const found = lines.find((one) => one.moves === text);
    if (found) return `${title}: ${found.name[0]!.toLowerCase()}${found.name.slice(1)}`;
  }
  return catalog.recognise(Game.replay(moves).positions).openings.at(-1)?.name ?? 'Línea sin nombre';
}

/** Cambia lo que se mira según el botón pulsado. Devuelve false si el botón no es de esta pantalla. */
export function browse(catalog: Catalog, { next, step, line, first, sound, sheet, sheetLine, pitfall }: DOMStringMap): boolean {
  const open = (moves: readonly string[], change: Partial<View>): void => {
    Object.assign(view, { line: moves, ply: moves.length, query: '', reading: false, pitfall: null, ...change });
  };
  if (next !== undefined) {
    const [from, to, promotion] = next.split(' ');
    const { position } = viewed();
    const san = toSan(position, { from: Number(from), to: Number(to), ...(promotion && { promotion: promotion as Promotion }) }, 'en');
    // Avanzar por la misma línea no la recorta.
    if (view.line[view.ply] === san) view.ply++;
    else open([...view.line.slice(0, view.ply), san], { sheet: view.sheet });
  } else if (step === '0') open([], { sheet: null });
  else if (step !== undefined) view.ply = Number(step);
  else if (line !== undefined) open(catalog.openings[Number(line)]!.moves, { sheet: null });
  else if (sheet !== undefined) {
    const found = SHEETS.find(({ id }) => id === sheet)!;
    // El diagrama enseña lo que comparten todas sus líneas.
    const [head = [], ...rest] = found.lines.map(({ moves }) => moves.split(' '));
    const split = head.findIndex((san, i) => rest.some((other) => other[i] !== san));
    open(head.slice(0, split), { sheet: found, reading: true });
  } else if (sheetLine !== undefined) open(view.sheet!.lines[Number(sheetLine)]!.moves.split(' '), { sheet: view.sheet });
  else if (pitfall !== undefined) {
    const found = view.sheet!.pitfalls[Number(pitfall)]!;
    open(found.moves.split(' '), { sheet: view.sheet, pitfall: found });
  } else if (first !== undefined) view.first = first;
  else if (sound !== undefined) view.sound = !view.sound;
  else return false;
  return true;
}

/** El marco: el buscador no se vuelve a pintar mientras se escribe. */
export const frameHtml = (): string => `<input id="search" type="search" autocomplete="off" placeholder="Busca: siciliana, Najdorf, B90, e4 c5…" aria-label="Buscar aperturas" value="${view.query.replace(/["&<]/g, '')}" />
  <div id="book"></div>`;

export const bookHtml = (catalog: Catalog, study: Study): string => (view.query.trim() ? resultsHtml(catalog)
  : view.reading ? sheetHtml(view.sheet!, study) : (view.line.length === 0 ? recallHtml(catalog, study) + sheetsHtml() : '') + placeHtml(catalog));

function resultsHtml(catalog: Catalog): string {
  const found = catalog.search(view.query, view);
  const filter = (value: string, text: string): string => `<button type="button" data-first="${value}" aria-pressed="${view.first === value}">${text}</button>`;
  return `<div class="filters">${filter('', 'Todas')}${filter('e4', '1. e4')}${filter('d4', '1. d4')}${filter('other', 'Otras')}<button type="button" data-sound aria-pressed="${view.sound}">Sin dudosas</button></div>
    <p>${found.length === 0 ? 'No hay ninguna con ese nombre.' : `${found.length} ${found.length === 1 ? 'línea' : 'líneas'}${found.length > LIMIT ? `. Se enseñan las ${LIMIT} más cortas` : ''}.`}</p>
    <div class="list">${found.slice(0, LIMIT).map((opening) => choice(`data-line="${catalog.openings.indexOf(opening)}"`, opening.name, `${opening.eco}. ${spanish(opening.moves)}`, doubt(opening))).join('')}</div>`;
}

const dayName = (day: string): string => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' }).format(new Date(`${day}T12:00`));

function recallHtml(catalog: Catalog, study: Study): string {
  const { lines } = study;
  if (lines.length === 0) return '';
  const today = dayOf();
  const due = dueLines(study, today).length;
  const sorted = [...lines].sort((a, b) => a.due.localeCompare(b.due));
  return `<h3>Tu repaso</h3>${due > 0 ? `<div class="practice"><button type="button" data-go="recall">Repasar ${due === 1 ? 'una línea' : `${due} líneas`}</button></div>` : `<p>Hoy no toca ninguna. La próxima, el ${dayName(sorted[0]!.due)}.</p>`}
    <details><summary>${lines.length === 1 ? 'La línea que repasas' : `Las ${lines.length} líneas que repasas`}</summary><ul class="recall">${sorted.map((one) => {
      const name = lineName(catalog, one);
      return `<li><span><b>${name}</b><small>Con ${SIDES[one.color]}. ${one.due <= today ? 'Toca hoy' : `Toca el ${dayName(one.due)}`}</small></span><button type="button" data-forget="${lineKey(one)}" aria-label="Quitar del repaso: ${name}">${iconHtml('trash')}</button></li>`;
    }).join('')}</ul></details>`;
}

const sheetsHtml = (): string => `<h3>Para estudiar</h3><div class="list">${SHEETS.map(({ id, title, color, lines }) => choice(`data-sheet="${id}"`, title, `Con ${SIDES[color]}, ${lines.length} líneas`)).join('')}</div>`;

function sheetHtml(sheet: Sheet, study: Study): string {
  const known = new Set(study.lines.map(lineKey));
  const missing = sheet.lines.filter(({ moves }) => !known.has(`${sheet.color} ${moves}`)).length;
  const list = (attribute: string, lines: readonly { readonly name: string; readonly moves: string }[]): string =>
    `<div class="list">${lines.map(({ name, moves }, i) => choice(`data-${attribute}="${i}"`, name, spanish(moves.split(' ')))).join('')}</div>`;
  return `<div class="steps"><button type="button" data-step="0">Inicio</button></div><h3 tabindex="-1">${sheet.title}</h3><p>Se estudia con ${SIDES[sheet.color]}.</p>
    <p class="prose">${sheet.idea}</p>
    <dl><dt>Plan de las blancas</dt><dd>${sheet.white}</dd><dt>Plan de las negras</dt><dd>${sheet.black}</dd></dl>
    <h3>Líneas</h3>${list('sheet-line', sheet.lines)}
    <div class="practice">${missing > 0 ? `<button type="button" data-go="learn">${missing === sheet.lines.length ? 'Añadirlas al repaso' : `Añadir las ${missing} que faltan al repaso`}</button>` : ''}</div>
    <p>${missing > 0 ? `Las del repaso vuelven a los ${DELAYS.slice(0, -1).join(', ')} y ${DELAYS.at(-1)} días.` : 'Están todas en tu repaso.'}</p>
    <h3>Errores típicos</h3>${list('pitfall', sheet.pitfalls)}`;
}

function placeHtml(catalog: Catalog): string {
  const { line, ply, sheet, pitfall } = view;
  const game = viewed();
  const here = catalog.at(game.position);
  const name = pitfall?.name ?? catalog.recognise(game.positions).openings.at(-1)?.name;
  const steps = Game.replay(line).notation('es').map((text, i) => `${i % 2 ? '' : `<span>${i / 2 + 1}.</span>`}<button type="button" data-step="${i + 1}" ${i + 1 === ply ? 'aria-current="true"' : ''}>${text}</button>`).join('');
  const next = pitfall ? [] : catalog.continuations(game.position);
  return `<h3>${line.length > 0 ? name ?? 'Línea sin nombre' : 'Todo el catálogo'}</h3>${here && !pitfall ? `<p>${here.eco}. ${here.original}</p>${doubt(here)}` : ''}
    ${pitfall ? `<p class="prose">Se equivocan las ${SIDES[pitfall.side]}. ${pitfall.why}</p>` : ''}
    ${line.length > 0 ? `<div class="steps">${sheet ? `<button type="button" data-sheet="${sheet.id}">Ficha</button>` : '<button type="button" data-step="0">Inicio</button>'}${steps}</div>` : ''}
    ${line.length > 0 && !pitfall ? '<div class="practice"><button type="button" data-practice="w">Practicar con blancas</button><button type="button" data-practice="b">Practicar con negras</button></div>' : ''}
    ${pitfall ? '' : `${line.length > 0 ? `<h3>${next.length > 0 ? 'Cómo puede seguir' : 'Aquí acaba el catálogo'}</h3>` : ''}
    <div class="list next">${next.map(({ move, san, opening, towards }) => choice(`data-next="${move.from} ${move.to} ${move.promotion ?? ''}"`, san, opening ? opening.name : `Hacia ${towards.name}`, doubt(opening))).join('')}</div>`}`;
}
