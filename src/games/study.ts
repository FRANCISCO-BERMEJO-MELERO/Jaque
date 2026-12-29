import { Game } from '../rules/index.ts';
import type { Color } from '../rules/index.ts';

/** Una línea de apertura que se repasa de memoria. */
export interface StudyLine {
  /** Jugadas en notación inglesa. */
  readonly moves: readonly string[];
  readonly color: Color;
  /** Cuántos plazos seguidos se ha acertado; 0 si aún no se ha repasado. */
  readonly step: number;
  /** El día en que toca, como «2026-01-31»: así se comparan como textos. */
  readonly due: string;
  /** El día del último cambio: al juntar dos copias manda el más reciente. */
  readonly seen: string;
}

/** Un capítulo aprobado del curso, con los mismos plazos de repaso que las líneas. */
export type ChapterStudy = Pick<StudyLine, 'step' | 'due' | 'seen'>;
export interface CourseStudy {
  /** Las lecciones terminadas, como «clavada-2». */
  readonly lessons: readonly string[];
  readonly chapters: Readonly<Record<string, ChapterStudy>>;
}

/** Lo que se estudia fuera de las partidas. */
export interface Study {
  readonly lines: readonly StudyLine[];
  /** Los finales superados, con las jugadas de la mejor vez. */
  readonly endings: Readonly<Record<string, number>>;
  /** Lo que se ha marcado como aprendido en «Aperturas», con las claves de `learnedKey`. */
  readonly learned: readonly string[];
  /** Las estrellas de cada reto superado, por su identificador. */
  readonly challenges: Readonly<Record<string, number>>;
  readonly course: CourseStudy;
}

export const EMPTY: Study = { lines: [], endings: {}, learned: [], challenges: {}, course: { lessons: [], chapters: {} } };
/** Días hasta el repaso siguiente. */
export const DELAYS = [1, 3, 7, 21] as const;

const format = (date: Date): string => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
export const dayOf = (time: number | Date = new Date()): string => format(new Date(time));
export function plusDays(day: string, count: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return format(new Date(year!, month! - 1, date! + count));
}

export const lineKey = ({ moves, color }: Pick<StudyLine, 'moves' | 'color'>): string => `${color} ${moves.join(' ')}`;
export const dueLines = ({ lines }: Study, today: string): StudyLine[] => lines.filter(({ due }) => due <= today);

/** Una línea nueva toca el mismo día. Las que ya estaban se quedan como están. */
export function addLines(study: Study, added: readonly Pick<StudyLine, 'moves' | 'color'>[], today: string): Study {
  const lines = new Map(study.lines.map((one) => [lineKey(one), one]));
  for (const { moves, color } of added) if (!lines.has(lineKey({ moves, color }))) lines.set(lineKey({ moves, color }), { moves, color, step: 0, due: today, seen: today });
  return { ...study, lines: [...lines.values()] };
}
export const removeLine = (study: Study, key: string): Study => ({ ...study, lines: study.lines.filter((one) => lineKey(one) !== key) });

/** Anota un repaso: acertar alarga el plazo y fallar vuelve al primero. */
function schedule<T extends ChapterStudy>(one: T, right: boolean, today: string): T {
  const step = right ? Math.min(one.step + 1, DELAYS.length) : 1;
  return { ...one, step, due: plusDays(today, DELAYS[step - 1]!), seen: today };
}
export function answerLine(study: Study, key: string, right: boolean, today: string): Study {
  return { ...study, lines: study.lines.map((one) => (lineKey(one) === key ? schedule(one, right, today) : one)) };
}

export const passEnding = (study: Study, id: string, moves: number): Study =>
  ({ ...study, endings: { ...study.endings, [id]: Math.min(moves, study.endings[id] ?? Infinity) } });

export const passChallenge = (study: Study, id: string, stars: number): Study =>
  ({ ...study, challenges: { ...study.challenges, [id]: Math.max(stars, study.challenges[id] ?? 0) } });

export const finishLesson = (study: Study, key: string): Study =>
  ({ ...study, course: { ...study.course, lessons: [...new Set([...study.course.lessons, key])] } });
/** Aprueba un capítulo o anota su repaso. Volver a aprobarlo antes de tiempo no cambia el plazo. */
export function answerChapter(study: Study, id: string, right: boolean, today: string): Study {
  const old = study.course.chapters[id];
  if (old && right && old.due > today) return study;
  return { ...study, course: { ...study.course, chapters: { ...study.course.chapters, [id]: schedule(old ?? { step: 0, due: today, seen: today }, right, today) } } };
}
export const dueChapters = ({ course }: Study, today: string): string[] => Object.keys(course.chapters).filter((id) => course.chapters[id]!.due <= today);

/** Se identifica por sus jugadas y no por el nombre, que cambia si se mejora la traducción. */
export const learnedKey = (kind: 'family' | 'variant' | 'line', moves: readonly string[]): string => `${kind} ${moves.join(' ')}`;
export const toggleLearned = (study: Study, key: string): Study =>
  ({ ...study, learned: study.learned.includes(key) ? study.learned.filter((one) => one !== key) : [...study.learned, key] });

/** Lee lo guardado o lo importado y descarta lo que no se entienda. */
export function readStudy(value: unknown): Study {
  if (typeof value !== 'object' || value === null) return EMPTY;
  const { lines, endings, learned, challenges, course } = value as Record<string, unknown>;
  const isDay = (day: unknown): day is string => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day);
  const isPlan = ({ step, due, seen }: Record<string, unknown>): boolean => isDay(due) && isDay(seen) && Number.isInteger(step) && (step as number) >= 0 && (step as number) <= DELAYS.length;
  const read = new Map<string, StudyLine>();
  for (const one of Array.isArray(lines) ? lines : []) {
    const { moves, color, step, due, seen } = (one ?? {}) as Record<string, unknown>;
    if ((color !== 'w' && color !== 'b') || !isPlan({ step, due, seen })) continue;
    if (!Array.isArray(moves) || moves.length === 0 || !moves.every((move) => typeof move === 'string')) continue;
    try {
      // La notación se rehace: así dos formas de escribir la misma jugada no son dos líneas.
      const line = { moves: Game.replay(moves).notation('en'), color, step: step as number, due: due as string, seen: seen as string } as const;
      read.set(lineKey(line), line);
    } catch { /* Una línea imposible se descarta. */ }
  }
  const passed = Object.entries(typeof endings === 'object' && endings !== null ? endings : {}).filter(([id, moves]) => /^[a-z-]{1,20}$/.test(id) && Number.isInteger(moves) && moves > 0);
  const marks = (Array.isArray(learned) ? learned : []).filter((key): key is string => typeof key === 'string' && /^(family|variant|line)( [\w+#=-]{2,7})+$/.test(key));
  const won = Object.entries(typeof challenges === 'object' && challenges !== null ? challenges : {}).filter(([id, stars]) => /^\w{5}$/.test(id) && [1, 2, 3].includes(stars));
  const { lessons, chapters } = (typeof course === 'object' && course !== null ? course : {}) as Record<string, unknown>;
  const done = (Array.isArray(lessons) ? lessons : []).filter((key): key is string => typeof key === 'string' && /^[a-z\d-]{1,24}-\d$/.test(key));
  const passedChapters = Object.entries(typeof chapters === 'object' && chapters !== null ? chapters : {})
    .filter(([id, one]) => /^[a-z\d-]{1,24}$/.test(id) && typeof one === 'object' && one !== null && isPlan(one as Record<string, unknown>))
    .map(([id, { step, due, seen }]) => [id, { step, due, seen }]);
  return { course: { lessons: [...new Set(done)], chapters: Object.fromEntries(passedChapters) as Record<string, ChapterStudy> }, lines: [...read.values()], endings: Object.fromEntries(passed) as Record<string, number>, learned: [...new Set(marks)], challenges: Object.fromEntries(won) as Record<string, number> };
}

/** Junta lo estudiado en dos dispositivos. */
export function mergeStudy(mine: Study, theirs: Study): Study {
  const lines = new Map(mine.lines.map((one) => [lineKey(one), one]));
  for (const one of theirs.lines) {
    const old = lines.get(lineKey(one));
    if (!old || one.seen > old.seen) lines.set(lineKey(one), one);
  }
  const chapters: Record<string, ChapterStudy> = { ...mine.course.chapters };
  for (const [id, one] of Object.entries(theirs.course.chapters)) if (!chapters[id] || one.seen > chapters[id].seen) chapters[id] = one;
  const course = { lessons: [...new Set([...mine.course.lessons, ...theirs.course.lessons])], chapters };
  const merged = Object.entries(theirs.endings).reduce<Study>((study, [id, moves]) => passEnding(study, id, moves), { ...mine, course, lines: [...lines.values()], learned: [...new Set([...mine.learned, ...theirs.learned])] });
  return Object.entries(theirs.challenges).reduce((study, [id, stars]) => passChallenge(study, id, stars), merged);
}

const MEMORY = 'jaque-estudio';
export function loadStudy(): Study {
  try {
    return readStudy(JSON.parse(localStorage.getItem(MEMORY) ?? 'null'));
  } catch {
    return EMPTY;
  }
}
/** Lanza un error si el navegador no deja guardar. */
export const saveStudy = (study: Study): void => localStorage.setItem(MEMORY, JSON.stringify(study));
