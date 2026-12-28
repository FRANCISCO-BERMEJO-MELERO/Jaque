import { CHAPTERS, isReady } from '../course/course.ts';
import { ENDINGS } from '../endings/endings.ts';
import { LEVELS } from '../engine/rival.ts';
import { trend } from '../games/progress.ts';
import type { GameErrors, Progress } from '../games/progress.ts';
import { CHALLENGES } from '../challenges/challenges.ts';
import { DELAYS } from '../games/study.ts';
import type { Study } from '../games/study.ts';

const SHOWN = 20;
const decimal = (value: number): string => new Intl.NumberFormat('es', { maximumFractionDigits: 1 }).format(value);
const errorsText = (count: number): string => (count === 0 ? 'Sin errores' : `${count} ${count === 1 ? 'error' : 'errores'}`);

/** Lo que se lee al señalar una columna. */
export const columnText = ({ errors, level, created }: GameErrors): string =>
  `${errorsText(errors)} contra ${LEVELS[level].name}, el ${new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' }).format(created)}`;

export function progressHtml({ levels, games, unrated }: Progress, drills: { readonly solved: number; readonly total: number }, study: Study): string {
  const tile = (label: string, value: string, detail: string): string => `<li><small>${label}</small><b>${value}</b><small>${detail}</small></li>`;
  const count = (kind: string): number => study.learned.filter((key) => key.startsWith(`${kind} `)).length;
  const known = study.lines.filter(({ step }) => step === DELAYS.length).length;
  return `<h3>Resultados por nivel</h3>${levels.length > 0 ? levelsHtml(levels) : '<p>Aquí saldrán cuando termines alguna partida contra la máquina.</p>'}
    <h3>Errores por partida</h3>${games.length > 0 ? columnsHtml(games.slice(-SHOWN)) : '<p>Aún no hay ninguna partida valorada de al menos diez jugadas tuyas.</p>'}
    ${unrated > 0 ? `<p>${unrated === 1 ? 'Falta una partida por valorar: ábrela' : `Faltan ${unrated} partidas por valorar: ábrelas`} en <button type="button" class="link" data-go="games">Mis partidas</button>.</p>` : ''}
    <h3>Práctica</h3><ul class="tiles">${tile('Capítulos del curso', String(Object.keys(study.course.chapters).length), `de ${CHAPTERS.filter(isReady).length}`)}${tile('Retos superados', String(Object.keys(study.challenges).length), `de ${CHALLENGES.length}`)}${tile('Ejercicios resueltos', String(drills.solved), `de ${drills.total}`)}${tile('Finales superados', String(ENDINGS.filter(({ id }) => study.endings[id]).length), `de ${ENDINGS.length}`)}${tile('Líneas en repaso', String(study.lines.length), `${known} ya en el plazo de ${DELAYS.at(-1)} días`)}${tile('Aperturas aprendidas', String(count('family')), `y ${count('variant')} ${count('variant') === 1 ? 'variante' : 'variantes'}`)}</ul>`;
}

const levelsHtml = (levels: Progress['levels']): string => `<table class="results"><thead><tr><th>Nivel</th><td></td><th><i class="won-mark"></i>Ganas</th><th><i class="drawn-mark"></i>Tablas</th><th><i class="lost-mark"></i>Pierdes</th></tr></thead>
  <tbody>${levels.map(({ level, won, drawn, lost }) => `<tr><th>${LEVELS[level].name}</th><td><span class="bar">${([['won', won], ['drawn', drawn], ['lost', lost]] as const).map(([kind, count]) => (count > 0 ? `<i class="${kind}-mark" style="flex-grow:${count}"></i>` : '')).join('')}</span></td><td>${won}</td><td>${drawn}</td><td>${lost}</td></tr>`).join('')}</tbody></table>`;

function columnsHtml(games: readonly GameErrors[]): string {
  const top = Math.max(1, ...games.map(({ errors }) => errors));
  const change = trend(games);
  const summary = change ? `Tus cinco últimas llevan ${decimal(change.now)} de media; las cinco anteriores, ${decimal(change.before)}.` : 'Errores y errores graves tuyos, de la partida más antigua a la más reciente.';
  return `<p>${summary}</p>
    <div class="columns"><span>${top}</span><span>0</span><div>${games.map((one) => `<button type="button" data-open="${one.id}" data-column="${columnText(one)}" aria-label="${columnText(one)}. Abrir la partida"><i style="height:${one.errors / top * 100}%"></i></button>`).join('')}</div></div>
    <p id="column" aria-live="polite">${columnText(games.at(-1)!)}.</p>`;
}
