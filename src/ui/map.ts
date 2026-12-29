import { CHALLENGES, MAX_STARS, PER_WORLD, WORLDS, currentOf, isOpen } from '../challenges/challenges.ts';
import type { Stars } from '../challenges/challenges.ts';
import { starsHtml } from './challenge.ts';
import { figureHtml, shadeHtml } from './pieces.ts';

/** Dónde cae cada reto, en tantos por ciento del ancho y en pasos de alto. El camino sigue de un mundo al siguiente. */
const across = (index: number): number => 50 + 34 * Math.sin(index * 0.8);
const up = (step: number): number => step + 0.5;

/** El mapa de los retos. Se sube: el primer mundo está abajo del todo. */
export function mapHtml(stars: Stars): string {
  const current = currentOf(stars);
  return `<div class="worlds">${WORLDS.map(({ name, piece, difficulty, goal }, world) => {
    const first = world * PER_WORLD;
    const won = CHALLENGES.slice(first, first + PER_WORLD).reduce((total, { id }) => total + (stars[id] ?? 0), 0);
    // Un punto más por cada lado para que el camino no se corte entre dos mundos.
    const road = (from: number, to: number): string => {
      const points = Array.from({ length: PER_WORLD + 2 }, (_, i) => first + i - 1).filter((index) => index >= from && index <= to);
      return points.map((index) => `${across(index)},${PER_WORLD - up(index - first)}`).join(' ');
    };
    const nodes = Array.from({ length: PER_WORLD }, (_, step) => {
      const index = first + step;
      const { id } = CHALLENGES[index]!;
      const [open, own, boss] = [isOpen(stars, index), stars[id] ?? 0, step === PER_WORLD - 1];
      const label = `${boss ? 'Reto final' : `Reto ${step + 1}`} del mundo ${world + 1}${own ? `, ${own} de ${MAX_STARS} estrellas` : open ? '' : ', cerrado'}`;
      return `<li style="--x:${across(index).toFixed(1)};--y:${up(step)}"><button type="button" class="node${boss ? ' boss' : ''}${own ? ' done' : ''}" data-challenge="${index}" aria-label="${label}" ${open ? '' : 'disabled'}${index === current ? ' aria-current="step"' : ''}>${boss ? shadeHtml(piece) : `<span>${step + 1}</span>`}${own ? starsHtml(own) : ''}</button>${index === current ? `<span class="walker" aria-hidden="true">${figureHtml('k', 'w')}</span>` : ''}</li>`;
    }).join('');
    return `<section class="world">${shadeHtml(piece)}<div class="gate"><p>Mundo ${world + 1}. ${difficulty}</p><h3>${name}</h3><p>${goal}</p><p class="won">${won} de ${PER_WORLD * MAX_STARS} estrellas</p></div>
      <ol style="--steps:${PER_WORLD}"><svg viewBox="0 0 100 ${PER_WORLD}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${road(0, CHALLENGES.length - 1)}" /><polyline class="walked" points="${road(0, current)}" /></svg>${nodes}</ol></section>`;
  }).join('')}</div>`;
}
