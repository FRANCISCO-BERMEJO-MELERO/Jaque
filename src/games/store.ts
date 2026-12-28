import { settle } from '../review/review.ts';
import type { SavedGame } from './record.ts';

const promised = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

let opened: Promise<IDBDatabase> | null = null;
function database(): Promise<IDBDatabase> {
  if (!opened) {
    const request = indexedDB.open('jaque', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('games', { keyPath: 'id' });
    opened = promised(request);
    // Si falla, el siguiente intento vuelve a abrirla.
    opened.catch(() => { opened = null; });
  }
  return opened;
}
const table = async (mode: IDBTransactionMode): Promise<IDBObjectStore> =>
  (await database()).transaction('games', mode).objectStore('games');

export const saveGame = async (game: SavedGame): Promise<void> => { await promised((await table('readwrite')).put(game)); };
export const deleteGame = async (id: string): Promise<void> => { await promised((await table('readwrite')).delete(id)); };

/** Todas las partidas: primero las que están a medias y, dentro de cada grupo, las más recientes. */
export async function listGames(): Promise<SavedGame[]> {
  const games = await promised<SavedGame[]>((await table('readonly')).getAll());
  // Las partidas valoradas antes de que existiera «sin nota» se corrigen al leerlas.
  const settled = games.map((game) => (game.marks ? { ...game, marks: game.marks.map((mark, ply) => mark && settle(mark, (ply % 2 === 0) === (game.startFen.split(' ')[1] === 'w') ? 'w' : 'b')) } : game));
  return settled.sort((a, b) => Number(a.result !== null) - Number(b.result !== null) || b.created - a.created);
}
