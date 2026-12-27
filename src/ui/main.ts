import { Game, opposite } from '../rules/index.ts';
import type { Color, DrawReason, GameStatus } from '../rules/index.ts';
import { Board } from './board.ts';
import { capturedBy, materialLead } from './layout.ts';
import { PIECE_NAMES, figureHtml } from './pieces.ts';

const SIDES: Readonly<Record<Color, string>> = { w: 'blancas', b: 'negras' };

const DRAWS: Readonly<Record<DrawReason, string>> = {
  'stalemate': 'rey ahogado',
  'insufficient-material': 'no queda material para dar mate',
  'threefold-repetition': 'la posición se ha repetido tres veces',
  'fifty-moves': '50 jugadas sin capturas ni avances de peón',
};

function describe(status: GameStatus, turn: Color): string {
  if (status.kind === 'checkmate') return `Jaque mate: ganan las ${SIDES[status.winner]}`;
  if (status.kind === 'draw') return `Tablas: ${DRAWS[status.reason]}`;
  return `${status.check ? 'Jaque. ' : ''}Juegan ${SIDES[turn]}`;
}

const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `
  <h1 aria-label="Jaque">${[...'JAQUE'].map((letter) => `<span aria-hidden="true">${letter}</span>`).join('')}</h1>
  <div class="table">
    <div class="tray" data-tray="top"></div>
    <div class="frame"><div data-board></div></div>
    <div class="tray" data-tray="bottom"></div>
  </div>
  <aside class="panel">
    <p class="status" role="status"></p>
    <ol class="moves" aria-label="Jugadas" tabindex="0"></ol>
    <div class="actions">
      <button type="button" data-action="undo">Deshacer</button>
      <button type="button" data-action="flip">Girar</button>
      <button type="button" data-action="new">Nueva partida</button>
    </div>
  </aside>`;

const find = <T extends HTMLElement>(selector: string): T => app.querySelector<T>(selector)!;
const status = find('.status');
const moveList = find<HTMLOListElement>('.moves');
const undoButton = find<HTMLButtonElement>('[data-action="undo"]');
const newButton = find<HTMLButtonElement>('[data-action="new"]');

let game = new Game();
let bottom: Color = 'w';

const board = new Board((move) => {
  game.play(move);
  render();
});
find('[data-board]').replaceWith(board.element);

function renderTray(tray: HTMLElement, color: Color): void {
  const pieces = capturedBy(game)[color];
  const lead = materialLead(game.position, color);
  const names = pieces.map((type) => PIECE_NAMES[type]).join(', ');
  tray.innerHTML = `<span class="side">${color === 'w' ? 'Blancas' : 'Negras'}</span>`
    + `<span class="captured" role="img" aria-label="${names ? `Ha capturado: ${names}` : 'Sin capturas'}">`
    + pieces.map((type) => figureHtml(type, opposite(color))).join('')
    + `</span>${lead > 0 ? `<span class="lead">+${lead}</span>` : ''}`;
  tray.classList.toggle('active', game.status.kind === 'playing' && game.position.turn === color);
}

function renderMoves(): void {
  const moves = game.notation('es');
  const rows: HTMLLIElement[] = [];
  for (let index = 0; index < moves.length; index += 2) {
    const row = document.createElement('li');
    for (const text of moves.slice(index, index + 2)) {
      const move = document.createElement('span');
      move.textContent = text;
      row.append(move);
    }
    rows.push(row);
  }
  rows.at(-1)?.lastElementChild?.classList.add('current');
  moveList.replaceChildren(...rows);
  moveList.scrollTo({ top: moveList.scrollHeight, left: moveList.scrollWidth });
}

function render(): void {
  const state = game.status;
  board.show({
    position: game.position,
    lastMove: game.moves.at(-1) ?? null,
    bottom,
    playable: state.kind === 'playing',
  });
  status.textContent = describe(state, game.position.turn);
  renderTray(find('[data-tray="top"]'), opposite(bottom));
  renderTray(find('[data-tray="bottom"]'), bottom);
  renderMoves();
  undoButton.disabled = newButton.disabled = game.moves.length === 0;
}

undoButton.addEventListener('click', () => {
  game.undo();
  render();
});
find('[data-action="flip"]').addEventListener('click', () => {
  bottom = opposite(bottom);
  render();
});
newButton.addEventListener('click', () => {
  game = new Game();
  render();
});

render();
