/** El menú: una ficha por opción y, detrás, su ilustración. Las imágenes salen de tools/covers. */
const COVERS = import.meta.glob<string>('./covers/*.webp', { eager: true, query: '?url', import: 'default' });

export type Option = 'seguir' | 'jugar' | 'ejercicios' | 'aperturas' | 'finales' | 'partidas' | 'progreso' | 'ajustes';
export const OPTIONS: Readonly<Record<Option, string>> = {
  seguir: 'Seguir', jugar: 'Jugar', ejercicios: 'Ejercicios', aperturas: 'Aperturas',
  finales: 'Finales', partidas: 'Mis partidas', progreso: 'Progreso', ajustes: 'Personalizar',
};

/** La ilustración de una opción; con la pantalla de pie se usa la vertical. */
export const coverHtml = (option: Option): string =>
  `<picture><source media="(orientation: portrait)" srcset="${COVERS[`./covers/${option}-tall.webp`]}" /><img src="${COVERS[`./covers/${option}.webp`]}" alt="" /></picture>`;

/** La misma ilustración para la cabecera de su pantalla, siempre apaisada. */
export const bannerHtml = (option: Option): string => `<img src="${COVERS[`./covers/${option}.webp`]}" alt="" />`;

/** Las fichas. La de seguir lleva la partida tal como está. */
export const shelfHtml = (chosen: Option, position: string | null, counts: Partial<Record<Option, number>>): string =>
  (Object.keys(OPTIONS) as Option[]).filter((option) => option !== 'seguir' || position).map((option) =>
    `<button type="button" data-option="${option}" ${option === chosen ? 'aria-current="true"' : ''}><span class="photo ${option}">${option === 'seguir' ? `<span class="mini">${position}</span>` : coverHtml(option)}</span><b>${OPTIONS[option]}</b>${counts[option] ? `<span class="count">${counts[option]}</span>` : ''}</button>`).join('');
