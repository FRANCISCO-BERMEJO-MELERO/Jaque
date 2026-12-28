import { DELAYS, dayOf, dueLines, lineKey } from '../games/study.ts';
import type { Study, StudyLine } from '../games/study.ts';
import { common, doubtfulFor, group, parts, shortest } from '../openings/catalog.ts';
import type { Catalog, Family, Opening } from '../openings/catalog.ts';
import { SHEETS } from '../openings/sheets.ts';
import type { Pitfall, Sheet } from '../openings/sheets.ts';
import { Game, toSan } from '../rules/index.ts';
import type { Color, Promotion } from '../rules/index.ts';
import { iconHtml } from './pieces.ts';

const PARTS = { idea: 'Idea', lines: 'Líneas', pitfalls: 'Errores' } as const;
type Part = keyof typeof PARTS;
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
  /** La familia abierta desde el índice; en otro caso vale la de la línea. */
  family: string | null;
  /** Lo que se ve de la ficha. */
  part: Part;
}
/** Lo que se está mirando en «Aperturas». */
export const view: View = { line: [], ply: 0, query: '', first: '', sound: false, sheet: null, reading: false, pitfall: null, family: null, part: 'idea' };
export const viewed = (): Game => Game.replay(view.line.slice(0, view.ply));

const LIMIT = 200;
const SIDES: Readonly<Record<Color, string>> = { w: 'blancas', b: 'negras' };
const numbered = (sans: readonly string[]): string => sans.map((text, i) => (i % 2 ? text : `${i / 2 + 1}. ${text}`)).join(' ');
const spanish = (moves: readonly string[]): string => numbered(Game.replay(moves).notation('es'));
const doubt = (opening: Opening | undefined): string => {
  const side = opening && doubtfulFor(opening);
  return side ? `<i class="doubt">Dudosa para las ${SIDES[side]}</i>` : '';
};
const capital = (text: string): string => text[0]!.toUpperCase() + text.slice(1);
/** Una fila de cualquier lista: el nombre, grande, y como mucho un dato a la derecha. */
const row = (attribute: string, title: string, aside: string | number = ''): string =>
  `<button type="button" class="row" ${attribute}><b>${title}</b>${aside === '' ? '' : `<small>${aside}</small>`}</button>`;
const press = (attribute: string, text: string, on: boolean): string => `<button type="button" ${attribute} aria-pressed="${on}">${text}</button>`;
const sheetMoves = ({ lines }: Sheet): readonly string[] => common(lines.map(({ moves }) => moves.split(' ')));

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
export function browse(catalog: Catalog, { next, step, line, first, sound, sheet, sheetLine, pitfall, family, part }: DOMStringMap): boolean {
  const open = (moves: readonly string[], change: Partial<View>): void => {
    Object.assign(view, { line: moves, ply: moves.length, query: '', reading: false, pitfall: null, family: null, ...change });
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
    // Al volver de una de sus líneas se sigue en la misma parte.
    if (view.sheet !== found) view.part = 'idea';
    // El tablero enseña lo que comparten todas sus líneas.
    open(sheetMoves(found), { sheet: found, reading: true });
  } else if (family !== undefined) open(catalog.families.find(({ name }) => name === family)!.start, { sheet: null, family });
  else if (part !== undefined) view.part = part as Part;
  else if (sheetLine !== undefined) open(view.sheet!.lines[Number(sheetLine)]!.moves.split(' '), { sheet: view.sheet });
  else if (pitfall !== undefined) {
    const found = view.sheet!.pitfalls[Number(pitfall)]!;
    open(found.moves.split(' '), { sheet: view.sheet, pitfall: found });
  } else if (first !== undefined) view.first = first;
  else if (sound !== undefined) view.sound = !view.sound;
  else return false;
  return true;
}

/** Si se ve la lista de todas las aperturas. */
export const atIndex = (): boolean => !view.query.trim() && !view.reading && view.line.length === 0 && !view.family;

/** El marco: el buscador no se vuelve a pintar mientras se escribe. */
export const frameHtml = (): string => `<input id="search" type="search" autocomplete="off" placeholder="Busca por nombre o jugadas" aria-label="Buscar aperturas por nombre, código o jugadas" value="${view.query.replace(/["&<]/g, '')}" />
  <div id="book"></div>`;

export const bookHtml = (catalog: Catalog, study: Study): string => (view.query.trim() ? resultsHtml(catalog)
  : view.reading ? sheetHtml(view.sheet!, study) : atIndex() ? recallHtml(catalog, study) + indexHtml(catalog) : placeHtml(catalog));

const filtersHtml = (last: string): string => `<div class="filters">${[['', 'Todas'], ['e4', '1. e4'], ['d4', '1. d4'], ['other', 'Otras']].map(([value, text]) => press(`data-first="${value}"`, text!, view.first === value)).join('')}${last}</div>`;

/** «Defensa siciliana» se busca por la «s»: el tipo va aparte. Con «de» o «del» detrás, el nombre no se entiende sin él. */
function familyRow({ name, lines }: Family): string {
  const [, kind = '', rest = name] = /^(Apertura|Defensa) (?!del? )(.*)$/.exec(name) ?? [];
  return row(`data-family="${name}"`, `${capital(rest)}${kind ? ` <span>${kind.toLowerCase()}</span>` : ''}`, lines.length);
}

/** Todas las aperturas del catálogo. */
function indexHtml(catalog: Catalog): string {
  const filters = filtersHtml(press('data-first="sheets"', 'Con ficha', view.first === 'sheets'));
  if (view.first === 'sheets') return `${filters}<div class="list">${SHEETS.map(({ id, title, color }) => row(`data-sheet="${id}"`, title, `con ${SIDES[color]}`)).join('')}</div>`;
  const shown = catalog.families.filter(({ start }) => !view.first || (view.first === 'other' ? !['e4', 'd4'].includes(start[0]!) : start[0] === view.first));
  return `${filters}<p class="count">${shown.length} aperturas y, a la derecha, sus líneas</p><div class="list">${shown.map(familyRow).join('')}</div>`;
}

function resultsHtml(catalog: Catalog): string {
  // «Con ficha» solo filtra el índice.
  const found = catalog.search(view.query, { ...view, first: view.first === 'sheets' ? '' : view.first });
  return `${filtersHtml(press('data-sound', 'Sin dudosas', view.sound))}
    <p class="count">${found.length === 0 ? 'No hay ninguna con ese nombre' : `${found.length} ${found.length === 1 ? 'línea' : 'líneas'}${found.length > LIMIT ? `. Se ven las ${LIMIT} más cortas` : ''}`}</p>
    <div class="list">${found.slice(0, LIMIT).map((opening) => row(`data-line="${catalog.openings.indexOf(opening)}"`, opening.name, opening.eco)).join('')}</div>`;
}

const dayName = (day: string): string => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' }).format(new Date(`${day}T12:00`));

function recallHtml(catalog: Catalog, study: Study): string {
  const { lines } = study;
  if (lines.length === 0) return '';
  const today = dayOf();
  const due = dueLines(study, today).length;
  const sorted = [...lines].sort((a, b) => a.due.localeCompare(b.due));
  return `${due > 0 ? `<div class="practice"><button type="button" data-go="recall">Repasar ${due === 1 ? 'una línea' : `${due} líneas`}</button></div>` : ''}
    <details><summary>${lines.length === 1 ? 'La línea que repasas' : `Las ${lines.length} líneas que repasas`}</summary><ul class="recall">${sorted.map((one) => {
      const name = lineName(catalog, one);
      return `<li><span><b>${name}</b><small>Con ${SIDES[one.color]}. ${one.due <= today ? 'Toca hoy' : `Toca el ${dayName(one.due)}`}</small></span><button type="button" data-forget="${lineKey(one)}" aria-label="Quitar del repaso: ${name}">${iconHtml('trash')}</button></li>`;
    }).join('')}</ul></details>`;
}

function sheetHtml(sheet: Sheet, study: Study): string {
  const known = new Set(study.lines.map(lineKey));
  const missing = sheet.lines.filter(({ moves }) => !known.has(`${sheet.color} ${moves}`)).length;
  const body: Record<Part, () => string> = {
    idea: () => `<p class="prose lead">${sheet.idea}</p><dl><dt>Blancas</dt><dd>${sheet.white}</dd><dt>Negras</dt><dd>${sheet.black}</dd></dl>`,
    lines: () => `<div class="list">${sheet.lines.map(({ name }, i) => row(`data-sheet-line="${i}"`, name)).join('')}</div>
      ${missing > 0 ? `<div class="practice"><button type="button" data-go="learn">${missing === sheet.lines.length ? 'Añadir al repaso' : `Añadir las ${missing} que faltan`}</button></div><p class="count">Vuelven a los ${DELAYS.slice(0, -1).join(', ')} y ${DELAYS.at(-1)} días</p>` : '<p class="count">Están todas en tu repaso</p>'}`,
    pitfalls: () => `<div class="list">${sheet.pitfalls.map(({ name }, i) => row(`data-pitfall="${i}"`, name)).join('')}</div>`,
  };
  return `${crumbs()}<h3 tabindex="-1">${sheet.title}</h3>
    <div class="filters">${(Object.keys(PARTS) as Part[]).map((part) => press(`data-part="${part}"`, PARTS[part], view.part === part)).join('')}</div>${body[view.part]()}`;
}

/** El camino de vuelta: siempre al índice y, si se está más dentro, a la familia o a la ficha. */
const crumbs = (...inner: string[]): string => `<nav class="crumbs" aria-label="Dónde estás">${['<button type="button" data-step="0">Todas</button>', ...inner].join('')}</nav>`;

function placeHtml(catalog: Catalog): string {
  const { line, ply, sheet, pitfall } = view;
  const game = viewed();
  const here = catalog.at(game.position);
  const known = here ?? catalog.recognise(game.positions).openings.at(-1);
  const place = known && parts(known.name);
  const family = catalog.families.find(({ name }) => name === (view.family ?? place?.family));
  const variant = view.family ? '' : place?.variant ?? '';
  const own = family && SHEETS.find((one) => parts(catalog.recognise(Game.replay(sheetMoves(one)).positions).openings.at(-1)?.name ?? '').family === family.name);
  const steps = Game.replay(line).notation('es').map((text, i) => {
    const button = `<button type="button" data-step="${i + 1}" ${i + 1 === ply ? 'aria-current="true"' : ''}>${text}</button>`;
    // El número no se separa de su jugada al cambiar de renglón.
    return i % 2 ? button : `<div><span>${i / 2 + 1}.</span>${button}</div>`;
  }).join('');
  const back = sheet ? [`<button type="button" data-sheet="${sheet.id}">${sheet.title}</button>`] : family && variant ? [`<button type="button" data-family="${family.name}">${family.name}</button>`] : [];
  const title = pitfall?.name ?? (variant ? capital(variant) : family?.name ?? 'Sin nombre');
  const head = `${crumbs(...back)}<h3 tabindex="-1">${title}</h3>${!pitfall && variant && place?.rest ? `<p class="lead">${capital(place.rest)}</p>` : ''}${here && !pitfall ? doubt(here) : ''}<div class="steps">${steps}</div>`;
  if (pitfall) return `${head}<p class="prose lead">Se equivocan las ${SIDES[pitfall.side]}. ${pitfall.why}</p>`;
  const next = catalog.continuations(game.position);
  return `${head}
    <h4>Practicar con</h4><div class="practice"><button type="button" data-practice="w">Blancas</button><button type="button" data-practice="b">Negras</button>${own && !sheet ? `<button type="button" class="link" data-sheet="${own.id}">Idea y planes</button>` : ''}</div>
    ${next.length > 0 ? `<h4>Siguiente jugada</h4><div class="next">${next.map(({ move, san, opening, towards }) => `<button type="button" data-next="${move.from} ${move.to} ${move.promotion ?? ''}" title="${opening?.name ?? `Hacia ${towards.name}`}">${san}</button>`).join('')}</div>` : ''}
    ${family && !sheet ? variantsHtml(catalog, family, variant, known) : ''}`;
}

/** Las variantes de una familia o, dentro de una variante, sus líneas. */
function variantsHtml(catalog: Catalog, family: Family, variant: string, current: Opening | undefined): string {
  const index = (one: Opening): string => `data-line="${catalog.openings.indexOf(one)}"`;
  if (!variant) {
    const groups = [...group(family.lines.filter(({ name }) => parts(name).variant), ({ name }) => parts(name).variant)].sort(([, a], [, b]) => b.length - a.length);
    return groups.length === 0 ? '' : `<h4>${groups.length === 1 ? 'Una variante' : `${groups.length} variantes`}</h4><div class="list">${groups.map(([name, lines]) =>
      row(index(shortest(lines)), capital(name), lines.length)).join('')}</div>`;
  }
  const lines = family.lines.filter(({ name }) => parts(name).variant === variant).sort((a, b) => a.moves.length - b.moves.length);
  if (lines.length < 2) return '';
  const names = lines.map(({ name }) => parts(name).rest);
  return `<h4>${lines.length} líneas</h4><div class="list">${lines.map((one, i) => {
    const name = names[i] ? capital(names[i]) : 'Línea principal';
    // Hay nombres repetidos: solo entonces hacen falta las jugadas para distinguirlos.
    const twin = names.indexOf(names[i]!) !== names.lastIndexOf(names[i]!);
    return row(`${index(one)}${one === current ? ' aria-current="true"' : ''}`, `${name}${twin ? `<span class="moves">${spanish(one.moves)}</span>` : ''}`);
  }).join('')}</div>`;
}
